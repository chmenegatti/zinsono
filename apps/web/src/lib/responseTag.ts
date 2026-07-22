import { db, type RequestModel } from "@/db";
import { classifyToken, type ResponseTag } from "./template";
import { jsonPath } from "./jsonpath";
import { b64ToText } from "./format";

const TOKEN_ANY = /\{\{\s*(.*?)\s*\}\}/g;

export interface TagCtx {
  /** Executa uma request e persiste a resposta (usado no auto-request). */
  send: (r: RequestModel) => Promise<void>;
  /** Ids já enviados nesta cadeia — evita loop. */
  visited: Set<string>;
}

async function latestBody(requestId: string): Promise<unknown> {
  const arr = await db.responses.where("requestId").equals(requestId).toArray();
  if (!arr.length) return undefined;
  const latest = arr.sort((a, b) => b.executedAt - a.executedAt)[0];
  const text = b64ToText(latest.bodyBase64);
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function resolveTag(tag: ResponseTag, ctx: TagCtx): Promise<string> {
  let body = await latestBody(tag.requestId);
  const needSend =
    tag.trigger === "always" ||
    (tag.trigger !== "never" && body === undefined);
  if (needSend && !ctx.visited.has(tag.requestId)) {
    const req = await db.requests.get(tag.requestId);
    if (req) {
      ctx.visited.add(tag.requestId);
      await ctx.send(req);
      body = await latestBody(tag.requestId);
    }
  }
  if (body === undefined) return "";
  const v = jsonPath(body, tag.jsonpath);
  if (v == null) return "";
  return typeof v === "string" ? v : JSON.stringify(v);
}

async function resolveStr(input: string, ctx: TagCtx): Promise<string> {
  const matches = [...input.matchAll(TOKEN_ANY)];
  let out = input;
  for (const m of matches) {
    const c = classifyToken(m[1]);
    if (c.kind === "response" && c.tag) {
      const val = await resolveTag(c.tag, ctx);
      out = out.replace(m[0], () => val);
    }
  }
  return out;
}

const check = (s: string): boolean => {
  for (const m of s.matchAll(TOKEN_ANY))
    if (classifyToken(m[1]).kind === "response") return true;
  return false;
};

/** Há alguma response tag na request? */
export function hasResponseTag(r: RequestModel): boolean {
  return (
    check(r.url) ||
    r.headers.some((h) => check(h.name) || check(h.value)) ||
    r.params.some((p) => check(p.name) || check(p.value)) ||
    check(r.body.content) ||
    r.body.formItems.some((f) => check(f.value)) ||
    [r.auth.token, r.auth.username, r.auth.password, r.auth.key, r.auth.value].some(
      check,
    )
  );
}

/** Devolve uma cópia da request com todas as response tags resolvidas. */
export async function resolveTagsInRequest(
  r: RequestModel,
  ctx: TagCtx,
): Promise<RequestModel> {
  const S = (s: string) => resolveStr(s, ctx);
  const copy = structuredClone(r);
  copy.url = await S(r.url);
  for (const h of copy.headers) {
    h.name = await S(h.name);
    h.value = await S(h.value);
  }
  for (const p of copy.params) {
    p.name = await S(p.name);
    p.value = await S(p.value);
  }
  copy.body.content = await S(r.body.content);
  for (const f of copy.body.formItems) f.value = await S(f.value);
  copy.auth.token = await S(r.auth.token);
  copy.auth.username = await S(r.auth.username);
  copy.auth.password = await S(r.auth.password);
  copy.auth.key = await S(r.auth.key);
  copy.auth.value = await S(r.auth.value);
  return copy;
}
