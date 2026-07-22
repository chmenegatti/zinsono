import type { ExecuteRequest, ExecuteResult } from "@zinsono/shared";
import { db, type RequestModel } from "@/db";
import { useUiStore } from "./store";
import { applyVarsToRequest, preparePayload, varMapFor } from "./prepare";
import { cookieHeaderFor, storeCookies } from "./cookies";
import { hasResponseTag, resolveTagsInRequest } from "./responseTag";

const HISTORY_CAP = 20;

export async function sendRequest(r: RequestModel, visited?: Set<string>) {
  const st = useUiStore.getState();
  if (st.sending[r.id]) return;
  if (!r.url.trim()) {
    st.setSendError(r.id, "URL vazia");
    return;
  }

  st.setSending(r.id, true);
  st.setSendError(r.id, null);
  try {
    const vars = await varMapFor(r);
    // 1) resolve variáveis primeiro — assim response tags vindas do valor de
    //    uma variável de environment ficam inlined nos campos.
    let effective = applyVarsToRequest(r, vars);
    // 2) resolve response tags (auto-request encadeado, com guarda de ciclo)
    if (hasResponseTag(effective)) {
      const chain = visited ?? new Set<string>();
      chain.add(r.id);
      effective = await resolveTagsInRequest(effective, {
        send: (req) => sendRequest(req, chain),
        visited: chain,
      });
    }

    const prepared = preparePayload(effective, vars);

    // Injeta cookies do jar (se a request não define Cookie explícito)
    let reqUrl: URL | null = null;
    try {
      reqUrl = new URL(prepared.url);
    } catch {
      /* URL inválida: proxy retorna erro tratado */
    }
    const headers = [...prepared.headers];
    if (reqUrl && !headers.some((h) => h.name.toLowerCase() === "cookie")) {
      const jar = await cookieHeaderFor(r.workspaceId, reqUrl);
      if (jar) headers.push({ name: "Cookie", value: jar });
    }

    const payload: ExecuteRequest = {
      method: prepared.method as ExecuteRequest["method"],
      url: prepared.url,
      headers: headers.map((h) => ({
        id: crypto.randomUUID(),
        name: h.name,
        value: h.value,
        enabled: true,
      })),
      body: prepared.body,
      options: {
        timeoutMs: 30_000,
        followRedirects: true,
        validateTLS: true,
        maxResponseBytes: 20 * 1024 * 1024,
      },
    };
    const res = await fetch("/api/execute", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data: unknown = await res.json();
    if (!res.ok) {
      const e = data as { error?: string; message?: string };
      throw new Error(e.message ?? e.error ?? `Proxy respondeu ${res.status}`);
    }
    const result = data as ExecuteResult;

    // Guarda Set-Cookie no jar do workspace
    if (reqUrl) {
      const setCookies = result.headers
        .filter(([k]) => k.toLowerCase() === "set-cookie")
        .map(([, v]) => v);
      if (setCookies.length) await storeCookies(r.workspaceId, reqUrl, setCookies);
    }

    await db.responses.add({
      id: crypto.randomUUID(),
      requestId: r.id,
      executedAt: Date.now(),
      ...result,
    });
    const all = await db.responses.where("requestId").equals(r.id).toArray();
    if (all.length > HISTORY_CAP) {
      const excess = all
        .sort((a, b) => a.executedAt - b.executedAt)
        .slice(0, all.length - HISTORY_CAP);
      await db.responses.bulkDelete(excess.map((e) => e.id));
    }
  } catch (err) {
    st.setSendError(r.id, err instanceof Error ? err.message : String(err));
  } finally {
    st.setSending(r.id, false);
  }
}
