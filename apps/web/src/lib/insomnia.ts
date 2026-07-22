import type { KeyValue } from "@zinsono/shared";
import { HTTP_METHODS } from "@zinsono/shared";
import {
  db,
  type BodyType,
  type Environment,
  type Folder,
  type RequestModel,
} from "@/db";

const uid = () => crypto.randomUUID();

interface Resource {
  _id: string;
  _type: string;
  parentId: string | null;
  [k: string]: unknown;
}

/* ---------------- Export ---------------- */

function kvToInso(items: KeyValue[]) {
  return items.map((i) => ({
    name: i.name,
    value: i.value,
    disabled: !i.enabled,
  }));
}

function authToInso(a: RequestModel["auth"]) {
  switch (a.type) {
    case "bearer":
      return { type: "bearer", token: a.token };
    case "basic":
      return { type: "basic", username: a.username, password: a.password };
    case "apikey":
      return { type: "apikey", key: a.key, value: a.value, addTo: a.addTo };
    default:
      return {};
  }
}

function bodyToInso(b: RequestModel["body"]) {
  if (b.type === "none") return {};
  if (b.type === "form")
    return {
      mimeType: "application/x-www-form-urlencoded",
      params: kvToInso(b.formItems),
    };
  return {
    mimeType: b.type === "json" ? "application/json" : "text/plain",
    text: b.content,
  };
}

export async function exportWorkspace(workspaceId: string) {
  const ws = await db.workspaces.get(workspaceId);
  if (!ws) throw new Error("Workspace não encontrado");
  const [folders, requests, envs] = await Promise.all([
    db.folders.where("workspaceId").equals(workspaceId).toArray(),
    db.requests.where("workspaceId").equals(workspaceId).toArray(),
    db.environments.where("workspaceId").equals(workspaceId).toArray(),
  ]);

  // ids estáveis por entidade
  const wid = `wrk_${ws.id}`;
  const fid = (id: string) => `fld_${id}`;
  const resources: Resource[] = [
    { _id: wid, _type: "workspace", parentId: null, name: ws.name },
  ];

  const base = envs.find((e) => e.isBase);
  const baseId = `env_${base?.id ?? uid()}`;
  if (base) {
    resources.push({
      _id: baseId,
      _type: "environment",
      parentId: wid,
      name: base.name,
      data: Object.fromEntries(
        base.vars.filter((v) => v.enabled).map((v) => [v.name, v.value]),
      ),
    });
  }
  for (const e of envs.filter((x) => !x.isBase)) {
    resources.push({
      _id: `env_${e.id}`,
      _type: "environment",
      parentId: baseId,
      name: e.name,
      color: e.color,
      data: Object.fromEntries(
        e.vars.filter((v) => v.enabled).map((v) => [v.name, v.value]),
      ),
    });
  }

  for (const f of folders) {
    resources.push({
      _id: fid(f.id),
      _type: "request_group",
      parentId: f.parentId ? fid(f.parentId) : wid,
      name: f.name,
      metaSortKey: f.sortKey,
    });
  }
  for (const r of requests) {
    resources.push({
      _id: `req_${r.id}`,
      _type: "request",
      parentId: r.folderId ? fid(r.folderId) : wid,
      name: r.name,
      method: r.method,
      url: r.url,
      headers: kvToInso(r.headers),
      parameters: kvToInso(r.params),
      body: bodyToInso(r.body),
      authentication: authToInso(r.auth),
      metaSortKey: r.sortKey,
    });
  }

  return {
    _type: "export",
    __export_format: 4,
    __export_date: new Date().toISOString(),
    __export_source: "zinsono:v1",
    resources,
  };
}

/* ---------------- Import ---------------- */

export function insoToKv(arr: unknown): KeyValue[] {
  if (!Array.isArray(arr)) return [];
  return arr.map((i: Record<string, unknown>) => ({
    id: uid(),
    name: String(i.name ?? ""),
    value: String(i.value ?? ""),
    enabled: !i.disabled,
  }));
}

export function insoToAuth(a: unknown): RequestModel["auth"] {
  const base: RequestModel["auth"] = {
    type: "none",
    token: "",
    username: "",
    password: "",
    key: "",
    value: "",
    addTo: "header",
  };
  if (!a || typeof a !== "object") return base;
  const o = a as Record<string, unknown>;
  const type = String(o.type ?? "");
  if (type === "bearer") return { ...base, type: "bearer", token: String(o.token ?? "") };
  if (type === "basic")
    return {
      ...base,
      type: "basic",
      username: String(o.username ?? ""),
      password: String(o.password ?? ""),
    };
  if (type === "apikey")
    return {
      ...base,
      type: "apikey",
      key: String(o.key ?? ""),
      value: String(o.value ?? ""),
      addTo: o.addTo === "query" ? "query" : "header",
    };
  return base;
}

export function insoToBody(b: unknown): RequestModel["body"] {
  const empty = { type: "none" as BodyType, content: "", formItems: [] };
  if (!b || typeof b !== "object") return empty;
  const o = b as Record<string, unknown>;
  const mime = String(o.mimeType ?? "");
  if (mime.includes("form-urlencoded"))
    return { type: "form", content: "", formItems: insoToKv(o.params) };
  if (o.text != null) {
    const isJson = mime.includes("json");
    return { type: isJson ? "json" : "text", content: String(o.text), formItems: [] };
  }
  return empty;
}

/** Importa export Insomnia v4 criando um novo workspace. Retorna o id. */
export async function importInsomnia(json: unknown): Promise<string> {
  const root = json as Record<string, unknown>;
  const resources = root.resources;
  if (!Array.isArray(resources)) throw new Error("Formato inválido (sem resources)");

  const res = resources as Resource[];
  const wsRes = res.find((r) => r._type === "workspace");
  const newWsId = uid();
  const wsName =
    (wsRes?.name as string) || (root.__export_source as string) || "Importado";
  await db.workspaces.add({ id: newWsId, name: wsName, createdAt: Date.now() });

  // Mapa de ids Insomnia → ids novos (workspace, folders)
  const idMap = new Map<string, string>();
  if (wsRes) idMap.set(wsRes._id, newWsId);

  // Environments
  const envRes = res.filter((r) => r._type === "environment");
  const baseRes = envRes.find((e) => idMap.get(e.parentId ?? "") === newWsId);
  const environments: Environment[] = [];
  const dataToVars = (data: unknown): KeyValue[] => {
    if (!data || typeof data !== "object") return [];
    return Object.entries(data as Record<string, unknown>).map(([k, v]) => ({
      id: uid(),
      name: k,
      value: typeof v === "string" ? v : JSON.stringify(v),
      enabled: true,
    }));
  };
  let sort = 1000;
  const baseNewId = uid();
  environments.push({
    id: baseNewId,
    workspaceId: newWsId,
    name: (baseRes?.name as string) ?? "Base",
    isBase: true,
    color: null,
    vars: dataToVars(baseRes?.data),
    sortKey: 0,
  });
  for (const e of envRes.filter((x) => x !== baseRes)) {
    environments.push({
      id: uid(),
      workspaceId: newWsId,
      name: (e.name as string) ?? "Environment",
      isBase: false,
      color: (e.color as string) ?? "#7c5fd3",
      vars: dataToVars(e.data),
      sortKey: (sort += 1000),
    });
  }

  // Folders — precisam de resolução de parentId em ordem topológica.
  const folderRes = res.filter((r) => r._type === "request_group");
  for (const f of folderRes) idMap.set(f._id, uid());
  const folders: Folder[] = folderRes.map((f) => {
    const parent = f.parentId ? idMap.get(f.parentId) : null;
    return {
      id: idMap.get(f._id)!,
      workspaceId: newWsId,
      parentId: parent && parent !== newWsId ? parent : null,
      name: (f.name as string) ?? "Pasta",
      sortKey: Number(f.metaSortKey) || 1000,
    };
  });

  // Requests
  const reqRes = res.filter((r) => r._type === "request");
  const requests: RequestModel[] = reqRes.map((r) => {
    const parent = r.parentId ? idMap.get(r.parentId) : null;
    const now = Date.now();
    return {
      id: uid(),
      workspaceId: newWsId,
      folderId: parent && parent !== newWsId ? parent : null,
      name: (r.name as string) ?? "Request",
      method: (HTTP_METHODS as readonly string[]).includes(String(r.method))
        ? (r.method as RequestModel["method"])
        : "GET",
      url: (r.url as string) ?? "",
      params: insoToKv(r.parameters),
      headers: insoToKv(r.headers),
      body: insoToBody(r.body),
      auth: insoToAuth(r.authentication),
      sortKey: Number(r.metaSortKey) || 1000,
      createdAt: now,
      updatedAt: now,
    };
  });

  await db.transaction(
    "rw",
    db.environments,
    db.folders,
    db.requests,
    async () => {
      await db.environments.bulkAdd(environments);
      await db.folders.bulkAdd(folders);
      await db.requests.bulkAdd(requests);
    },
  );

  return newWsId;
}
