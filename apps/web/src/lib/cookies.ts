import { db, type Cookie } from "@/db";

const uid = () => crypto.randomUUID();

/** Diretório do path da request (RFC 6265 §5.1.4). */
function defaultPath(pathname: string): string {
  if (!pathname.startsWith("/") || pathname === "/") return "/";
  const idx = pathname.lastIndexOf("/");
  return idx <= 0 ? "/" : pathname.slice(0, idx);
}

interface ParsedCookie {
  domain: string;
  hostOnly: boolean;
  path: string;
  name: string;
  value: string;
  secure: boolean;
  httpOnly: boolean;
  expires: number | null;
}

/** Faz parse de um header Set-Cookie relativo à URL da request. */
export function parseSetCookie(header: string, reqUrl: URL): ParsedCookie | null {
  const parts = header.split(";");
  const first = parts.shift();
  if (!first) return null;
  const eq = first.indexOf("=");
  if (eq < 0) return null;
  const name = first.slice(0, eq).trim();
  const value = first.slice(eq + 1).trim();
  if (!name) return null;

  let domain = reqUrl.hostname.toLowerCase();
  let hostOnly = true;
  let path = defaultPath(reqUrl.pathname);
  let secure = false;
  let httpOnly = false;
  let expires: number | null = null;

  for (const attr of parts) {
    const i = attr.indexOf("=");
    const key = (i < 0 ? attr : attr.slice(0, i)).trim().toLowerCase();
    const val = i < 0 ? "" : attr.slice(i + 1).trim();
    if (key === "domain" && val) {
      domain = val.replace(/^\./, "").toLowerCase();
      hostOnly = false;
    } else if (key === "path" && val.startsWith("/")) {
      path = val;
    } else if (key === "secure") {
      secure = true;
    } else if (key === "httponly") {
      httpOnly = true;
    } else if (key === "max-age") {
      const s = Number(val);
      if (!Number.isNaN(s)) expires = Date.now() + s * 1000;
    } else if (key === "expires" && expires === null) {
      const t = Date.parse(val);
      if (!Number.isNaN(t)) expires = t;
    }
  }

  return { domain, hostOnly, path, name, value, secure, httpOnly, expires };
}

/** Persiste os Set-Cookie de uma resposta no jar do workspace. */
export async function storeCookies(
  workspaceId: string,
  reqUrl: URL,
  setCookieHeaders: string[],
) {
  for (const header of setCookieHeaders) {
    const c = parseSetCookie(header, reqUrl);
    if (!c) continue;

    // remove cookie existente com mesma identidade (domain+path+name)
    const dupes = await db.cookies
      .where("[workspaceId+domain]")
      .equals([workspaceId, c.domain])
      .and((x) => x.path === c.path && x.name === c.name)
      .toArray();
    if (dupes.length) await db.cookies.bulkDelete(dupes.map((d) => d.id));

    // expira no passado = deletar
    if (c.expires !== null && c.expires <= Date.now()) continue;

    await db.cookies.add({
      id: uid(),
      workspaceId,
      createdAt: Date.now(),
      ...c,
    });
  }
}

function domainMatch(cookie: Cookie, host: string): boolean {
  if (cookie.hostOnly) return cookie.domain === host;
  return host === cookie.domain || host.endsWith("." + cookie.domain);
}

function pathMatch(cookiePath: string, reqPath: string): boolean {
  if (cookiePath === reqPath) return true;
  if (reqPath.startsWith(cookiePath)) {
    return cookiePath.endsWith("/") || reqPath[cookiePath.length] === "/";
  }
  return false;
}

/** Header Cookie (name=value; …) para a URL, a partir do jar. */
export async function cookieHeaderFor(
  workspaceId: string,
  reqUrl: URL,
): Promise<string> {
  const host = reqUrl.hostname.toLowerCase();
  const isHttps = reqUrl.protocol === "https:";
  const all = await db.cookies
    .where("workspaceId")
    .equals(workspaceId)
    .toArray();

  const now = Date.now();
  const expiredIds: string[] = [];
  const matched: Cookie[] = [];
  for (const c of all) {
    if (c.expires !== null && c.expires <= now) {
      expiredIds.push(c.id);
      continue;
    }
    if (c.secure && !isHttps) continue;
    if (!domainMatch(c, host)) continue;
    if (!pathMatch(c.path, reqUrl.pathname)) continue;
    matched.push(c);
  }
  if (expiredIds.length) await db.cookies.bulkDelete(expiredIds);

  // paths mais específicos primeiro (RFC 6265 §5.4)
  matched.sort((a, b) => b.path.length - a.path.length);
  return matched.map((c) => `${c.name}=${c.value}`).join("; ");
}

export async function clearCookies(workspaceId: string) {
  const ids = await db.cookies.where("workspaceId").equals(workspaceId).primaryKeys();
  await db.cookies.bulkDelete(ids);
}

export async function deleteCookie(id: string) {
  await db.cookies.delete(id);
}
