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
  meta?: { sortKey?: number; id?: string };
}

/**
 * Converte a nunjucks response tag do Insomnia em nossa forma:
 * {% response 'body','req_x','b64::<b64path>::46b','always',60 %}
 *   → {{ res|<newId>|<b64path>|<trigger> }}
 * Remapeia o id da request (req_x → novo uuid).
 */
function convertResponseTags(input: string, idMap: Map<string, string>): string {
  return input.replace(/\{%\s*response\s+([^%]*?)%\}/g, (_whole, args: string) => {
    const parts = args
      .split(",")
      .map((s) => s.trim().replace(/^['"]|['"]$/g, ""));
    const reqId = parts[1] ?? "";
    const filterArg = parts[2] ?? "";
    let trigger = parts[3] ?? "no-history";
    if (trigger === "when-expired") trigger = "no-history";
    if (!["always", "no-history", "never"].includes(trigger))
      trigger = "no-history";
    // filtro: b64::<base64>::46b  ou JSONPath cru
    let b64 = "";
    const m = filterArg.match(/b64::(.*?)::/);
    if (m) b64 = m[1];
    else {
      try {
        b64 = btoa(filterArg || "$");
      } catch {
        b64 = btoa("$");
      }
    }
    const newId = idMap.get(reqId) ?? reqId;
    return `{{ res|${newId}|${b64}|${trigger} }}`;
  });
}

function applyTags(r: RequestModel, idMap: Map<string, string>): RequestModel {
  const C = (s: string) => convertResponseTags(s, idMap);
  r.url = C(r.url);
  for (const h of r.headers) {
    h.name = C(h.name);
    h.value = C(h.value);
  }
  for (const p of r.params) {
    p.name = C(p.name);
    p.value = C(p.value);
  }
  r.body.content = C(r.body.content);
  for (const f of r.body.formItems) f.value = C(f.value);
  r.auth.token = C(r.auth.token);
  r.auth.username = C(r.auth.username);
  r.auth.password = C(r.auth.password);
  r.auth.key = C(r.auth.key);
  r.auth.value = C(r.auth.value);
  return r;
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
  // meta.id (Insomnia) → novo uuid, p/ remapear response tags depois
  const idMap = new Map<string, string>();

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
        const newId = uid();
        if (it.meta?.id) idMap.set(it.meta.id, newId);
        requests.push(
          normalizeRequest({
            id: newId,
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

  // 2º passo: converte {% response %} do Insomnia e remapeia ids
  // (nos campos das requests e nos valores das variáveis de environment)
  for (const r of requests) applyTags(r, idMap);
  for (const env of environments)
    for (const v of env.vars) v.value = convertResponseTags(v.value, idMap);

  await db.transaction("rw", db.environments, db.folders, db.requests, async () => {
    await db.environments.bulkAdd(environments);
    await db.folders.bulkAdd(folders);
    await db.requests.bulkAdd(requests);
  });

  return newWsId;
}
