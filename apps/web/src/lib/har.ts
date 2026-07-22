import { HTTP_METHODS } from "@zinsono/shared";
import { db, type Folder, type RequestModel } from "@/db";
import { insoToKv } from "./insomnia";

const uid = () => crypto.randomUUID();

interface HarPostData {
  mimeType?: string;
  text?: string;
  params?: unknown;
}
interface HarRequest {
  method?: string;
  url?: string;
  headers?: unknown;
  postData?: HarPostData;
}
interface HarEntry {
  request?: HarRequest;
}

function harBody(pd: HarPostData | undefined): RequestModel["body"] {
  const empty = { type: "none" as const, content: "", formItems: [] };
  if (!pd) return empty;
  const mime = String(pd.mimeType ?? "");
  if (mime.includes("form-urlencoded") && Array.isArray(pd.params))
    return { type: "form", content: "", formItems: insoToKv(pd.params) };
  if (pd.text != null)
    return {
      type: mime.includes("json") ? "json" : "text",
      content: String(pd.text),
      formItems: [],
    };
  return empty;
}

function reqName(method: string, url: string): string {
  try {
    const u = new URL(url);
    return `${method} ${u.pathname}${u.search}` || `${method} /`;
  } catch {
    return `${method} ${url}`;
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return "outros";
  }
}

/** Importa um HTTP Archive (HAR) — cria workspace, agrupa requests por host. */
export async function importHar(root: Record<string, unknown>): Promise<string> {
  const log = root.log as { entries?: unknown; creator?: { name?: string } } | undefined;
  const entries = log?.entries;
  if (!Array.isArray(entries)) throw new Error("HAR inválido (sem log.entries)");

  const newWsId = uid();
  const wsName = log?.creator?.name
    ? `HAR — ${log.creator.name}`
    : "Importado (HAR)";
  await db.workspaces.add({ id: newWsId, name: wsName, createdAt: Date.now() });

  // base env vazio
  const baseEnvId = uid();

  // uma pasta por host
  const folderByHost = new Map<string, string>();
  const folders: Folder[] = [];
  const requests: RequestModel[] = [];
  let folderSort = 1000;
  let reqSort = 1000;

  for (const e of entries as HarEntry[]) {
    const req = e.request;
    if (!req?.url) continue;
    const url = String(req.url);
    const method = (HTTP_METHODS as readonly string[]).includes(
      String(req.method).toUpperCase(),
    )
      ? (String(req.method).toUpperCase() as RequestModel["method"])
      : "GET";

    const host = hostOf(url);
    let folderId = folderByHost.get(host);
    if (!folderId) {
      folderId = uid();
      folderByHost.set(host, folderId);
      folders.push({
        id: folderId,
        workspaceId: newWsId,
        parentId: null,
        name: host,
        sortKey: (folderSort += 1000),
      });
    }

    // headers HAR: name/value; descarta pseudo-headers HTTP/2 (:method, :path…)
    const headers = insoToKv(req.headers).filter((h) => !h.name.startsWith(":"));

    const now = Date.now();
    requests.push({
      id: uid(),
      workspaceId: newWsId,
      folderId,
      name: reqName(method, url),
      method,
      url,
      params: [],
      headers,
      body: harBody(req.postData),
      auth: {
        type: "none",
        token: "",
        username: "",
        password: "",
        key: "",
        value: "",
        addTo: "header",
      },
      sortKey: (reqSort += 1000),
      createdAt: now,
      updatedAt: now,
    });
  }

  await db.transaction("rw", db.environments, db.folders, db.requests, async () => {
    await db.environments.add({
      id: baseEnvId,
      workspaceId: newWsId,
      name: "Base",
      isBase: true,
      color: null,
      vars: [],
      sortKey: 0,
    });
    await db.folders.bulkAdd(folders);
    await db.requests.bulkAdd(requests);
  });

  return newWsId;
}
