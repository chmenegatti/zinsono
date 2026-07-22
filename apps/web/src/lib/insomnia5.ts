import { HTTP_METHODS } from "@zinsono/shared";
import {
  db,
  type Environment,
  type Folder,
  type RequestModel,
} from "@/db";
import { insoToAuth, insoToBody, insoToKv } from "./insomnia";

const uid = () => crypto.randomUUID();

// Insomnia v5 usa nunjucks com prefixo `_.` → {{ _.foo }}. Normaliza pra {{ foo }}.
const NJ = /\{\{\s*_\.\s*([\w.-]+)\s*\}\}/g;
const norm = (s: string): string => s.replace(NJ, "{{ $1 }}");

function normalizeRequest(r: RequestModel): RequestModel {
  r.url = norm(r.url);
  r.headers = r.headers.map((h) => ({ ...h, name: norm(h.name), value: norm(h.value) }));
  r.params = r.params.map((p) => ({ ...p, name: norm(p.name), value: norm(p.value) }));
  r.body = {
    ...r.body,
    content: norm(r.body.content),
    formItems: r.body.formItems.map((f) => ({ ...f, value: norm(f.value) })),
  };
  r.auth = {
    ...r.auth,
    token: norm(r.auth.token),
    username: norm(r.auth.username),
    password: norm(r.auth.password),
    key: norm(r.auth.key),
    value: norm(r.auth.value),
  };
  return r;
}

interface V5Item {
  name?: string;
  url?: string;
  method?: string;
  headers?: unknown;
  parameters?: unknown;
  body?: unknown;
  authentication?: unknown;
  children?: V5Item[];
  meta?: { sortKey?: number };
}

function dataToVars(data: unknown) {
  if (!data || typeof data !== "object") return [];
  return Object.entries(data as Record<string, unknown>).map(([k, v]) => ({
    id: uid(),
    name: k,
    value: norm(typeof v === "string" ? v : JSON.stringify(v)),
    enabled: true,
  }));
}

/** Importa export Insomnia v5 (YAML/JSON) criando um novo workspace. */
export async function importInsomniaV5(root: Record<string, unknown>): Promise<string> {
  const newWsId = uid();
  const wsName = (root.name as string) || "Importado (v5)";
  await db.workspaces.add({ id: newWsId, name: wsName, createdAt: Date.now() });

  // ---- environments ----
  const environments: Environment[] = [];
  const envRoot = root.environments as
    | { name?: string; data?: unknown; subEnvironments?: unknown }
    | undefined;
  environments.push({
    id: uid(),
    workspaceId: newWsId,
    name: (envRoot?.name as string) || "Base",
    isBase: true,
    color: null,
    vars: dataToVars(envRoot?.data),
    sortKey: 0,
  });
  const subs = envRoot?.subEnvironments;
  if (Array.isArray(subs)) {
    let sort = 1000;
    for (const sub of subs as Record<string, unknown>[]) {
      environments.push({
        id: uid(),
        workspaceId: newWsId,
        name: (sub.name as string) || "Environment",
        isBase: false,
        color: (sub.color as string) ?? "#7c5fd3",
        vars: dataToVars(sub.data),
        sortKey: (sort += 1000),
      });
    }
  }

  // ---- collection (pastas + requests, recursivo) ----
  const folders: Folder[] = [];
  const requests: RequestModel[] = [];

  const walk = (items: V5Item[], parentId: string | null) => {
    let sort = 1000;
    for (const it of items) {
      const sortKey = it.meta?.sortKey ?? sort;
      if (Array.isArray(it.children)) {
        const fid = uid();
        folders.push({
          id: fid,
          workspaceId: newWsId,
          parentId,
          name: it.name || "Pasta",
          sortKey,
        });
        walk(it.children, fid);
      } else if (it.url !== undefined || it.method !== undefined) {
        const method = (HTTP_METHODS as readonly string[]).includes(
          String(it.method),
        )
          ? (it.method as RequestModel["method"])
          : "GET";
        const url = String(it.url ?? "");
        const now = Date.now();
        requests.push(
          normalizeRequest({
            id: uid(),
            workspaceId: newWsId,
            folderId: parentId,
            name: it.name || url || "Request",
            method,
            url,
            params: insoToKv(it.parameters),
            headers: insoToKv(it.headers),
            body: insoToBody(it.body),
            auth: insoToAuth(it.authentication),
            sortKey,
            createdAt: now,
            updatedAt: now,
          }),
        );
      }
      sort += 1000;
    }
  };

  const collection = root.collection;
  if (Array.isArray(collection)) walk(collection as V5Item[], null);

  await db.transaction("rw", db.environments, db.folders, db.requests, async () => {
    await db.environments.bulkAdd(environments);
    await db.folders.bulkAdd(folders);
    await db.requests.bulkAdd(requests);
  });

  return newWsId;
}
