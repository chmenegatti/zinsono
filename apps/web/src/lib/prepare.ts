import type { KeyValue } from "@zinsono/shared";
import { db, type RequestModel } from "@/db";
import { useUiStore } from "./store";
import { buildVarMap } from "./env";
import { resolveTemplate, type VarMap } from "./template";

export interface PreparedRequest {
  method: string;
  url: string;
  headers: { name: string; value: string }[];
  body: string | null;
}

export async function varMapFor(r: RequestModel): Promise<VarMap> {
  const activeSubId =
    useUiStore.getState().activeEnvByWorkspace[r.workspaceId] ?? null;
  const envs = await db.environments
    .where("workspaceId")
    .equals(r.workspaceId)
    .toArray();
  return buildVarMap(envs, activeSubId);
}

/**
 * Substitui `{{ var }}` em todos os campos, deixando response tags `{{ res| }}`
 * intactas. Usado antes de resolver as tags — assim uma tag que veio do valor
 * de uma variável de environment também é inlined e depois resolvida.
 */
export function applyVarsToRequest(r: RequestModel, vars: VarMap): RequestModel {
  const S = (s: string) => resolveTemplate(s, vars);
  const copy = structuredClone(r);
  copy.url = S(r.url);
  for (const h of copy.headers) {
    h.name = S(h.name);
    h.value = S(h.value);
  }
  for (const p of copy.params) {
    p.name = S(p.name);
    p.value = S(p.value);
  }
  copy.body.content = S(r.body.content);
  for (const f of copy.body.formItems) f.value = S(f.value);
  copy.auth.token = S(r.auth.token);
  copy.auth.username = S(r.auth.username);
  copy.auth.password = S(r.auth.password);
  copy.auth.key = S(r.auth.key);
  copy.auth.value = S(r.auth.value);
  return copy;
}

function buildUrl(rawUrl: string, params: KeyValue[], vars: VarMap): string {
  let url = resolveTemplate(rawUrl.trim(), vars);
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(url)) url = `http://${url}`;
  const enabled = params.filter((p) => p.enabled && p.name.trim());
  if (enabled.length === 0) return url;
  const u = new URL(url);
  for (const p of enabled) {
    u.searchParams.append(
      resolveTemplate(p.name, vars),
      resolveTemplate(p.value, vars),
    );
  }
  return u.toString();
}

function applyAuth(
  r: RequestModel,
  headers: { name: string; value: string }[],
  extraParams: KeyValue[],
  vars: VarMap,
) {
  const a = r.auth;
  if (a.type === "bearer" && a.token.trim()) {
    headers.push({
      name: "Authorization",
      value: `Bearer ${resolveTemplate(a.token, vars)}`,
    });
  } else if (a.type === "basic" && (a.username || a.password)) {
    const raw = `${resolveTemplate(a.username, vars)}:${resolveTemplate(a.password, vars)}`;
    headers.push({ name: "Authorization", value: `Basic ${btoa(raw)}` });
  } else if (a.type === "apikey" && a.key.trim()) {
    const name = resolveTemplate(a.key, vars);
    const value = resolveTemplate(a.value, vars);
    if (a.addTo === "query")
      extraParams.push({ id: crypto.randomUUID(), name, value, enabled: true });
    else headers.push({ name, value });
  }
}

/** Constrói a request final (com templates resolvidos, auth e params aplicados). */
export function preparePayload(r: RequestModel, vars: VarMap): PreparedRequest {
  const headers: { name: string; value: string }[] = r.headers
    .filter((h) => h.enabled && h.name.trim())
    .map((h) => ({
      name: resolveTemplate(h.name, vars),
      value: resolveTemplate(h.value, vars),
    }));
  const extraParams: KeyValue[] = [];
  applyAuth(r, headers, extraParams, vars);

  const url = buildUrl(r.url, [...r.params, ...extraParams], vars);

  let body: string | null = null;
  const hasCT = () => headers.some((h) => h.name.toLowerCase() === "content-type");
  if (r.body.type === "form") {
    const usp = new URLSearchParams();
    for (const f of r.body.formItems) {
      if (f.enabled && f.name.trim())
        usp.append(resolveTemplate(f.name, vars), resolveTemplate(f.value, vars));
    }
    body = usp.toString();
    if (!hasCT())
      headers.push({
        name: "Content-Type",
        value: "application/x-www-form-urlencoded",
      });
  } else if (r.body.type !== "none" && r.body.content) {
    body = resolveTemplate(r.body.content, vars);
    if (r.body.type === "json" && !hasCT())
      headers.push({ name: "Content-Type", value: "application/json" });
  }

  return { method: r.method, url, headers, body };
}
