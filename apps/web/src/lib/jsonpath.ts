/**
 * Avaliador JSONPath mínimo — suporta $, .chave, [i], ['chave'], ["chave"].
 * Suficiente pra extrair tokens de respostas (ex.: $.access_token, $.data[0].id).
 */
export function jsonPath(data: unknown, path: string): unknown {
  const p = (path ?? "").trim();
  if (!p || p === "$") return data;
  const body = p.startsWith("$") ? p.slice(1) : p;
  const re = /\.([\w$-]+)|\[(\d+)\]|\['([^']*)'\]|\["([^"]*)"\]/g;
  let cur: unknown = data;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body)) !== null) {
    if (cur == null || typeof cur !== "object") return undefined;
    const key = m[1] ?? m[2] ?? m[3] ?? m[4];
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}
