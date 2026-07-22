import type { HttpMethod } from "@zinsono/shared";
import { HTTP_METHODS } from "@zinsono/shared";
import type { RequestModel } from "@/db";

/** Tokeniza uma linha de shell respeitando aspas e continuações de linha. */
function tokenize(input: string): string[] {
  const s = input.replace(/\\\r?\n/g, " ");
  const tokens: string[] = [];
  let cur = "";
  let quote: '"' | "'" | null = null;
  let has = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === "\\" && quote === '"' && i + 1 < s.length) {
        cur += s[++i];
      } else cur += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      has = true;
    } else if (c === "\\" && i + 1 < s.length) {
      cur += s[++i];
    } else if (/\s/.test(c)) {
      if (has || cur) tokens.push(cur);
      cur = "";
      has = false;
    } else {
      cur += c;
      has = true;
    }
  }
  if (has || cur) tokens.push(cur);
  return tokens;
}

const uid = () => crypto.randomUUID();

export type ParsedCurl = Pick<
  RequestModel,
  "method" | "url" | "headers" | "body" | "auth"
>;

export function parseCurl(input: string): ParsedCurl {
  const raw = input.trim().replace(/^curl\s+/, "");
  const tokens = tokenize(raw);

  let method: HttpMethod | null = null;
  let url = "";
  const headers: RequestModel["headers"] = [];
  let bodyContent = "";
  let hasBody = false;
  const auth: RequestModel["auth"] = {
    type: "none",
    token: "",
    username: "",
    password: "",
    key: "",
    value: "",
    addTo: "header",
  };

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const next = () => tokens[++i] ?? "";
    if (t === "-X" || t === "--request") {
      const m = next().toUpperCase();
      if ((HTTP_METHODS as readonly string[]).includes(m)) method = m as HttpMethod;
    } else if (t === "-H" || t === "--header") {
      const h = next();
      const idx = h.indexOf(":");
      if (idx > 0)
        headers.push({
          id: uid(),
          name: h.slice(0, idx).trim(),
          value: h.slice(idx + 1).trim(),
          enabled: true,
        });
    } else if (
      t === "-d" ||
      t === "--data" ||
      t === "--data-raw" ||
      t === "--data-binary" ||
      t === "--data-urlencode"
    ) {
      bodyContent += (bodyContent ? "&" : "") + next();
      hasBody = true;
    } else if (t === "-u" || t === "--user") {
      const cred = next();
      const idx = cred.indexOf(":");
      auth.type = "basic";
      auth.username = idx >= 0 ? cred.slice(0, idx) : cred;
      auth.password = idx >= 0 ? cred.slice(idx + 1) : "";
    } else if (t === "--url") {
      url = next();
    } else if (!t.startsWith("-") && !url) {
      url = t;
    }
    // flags sem valor (-L, -k, --compressed, etc.) ignoradas
  }

  const looksJson = /^\s*[[{]/.test(bodyContent);
  return {
    method: method ?? (hasBody ? "POST" : "GET"),
    url,
    headers,
    body: {
      type: hasBody ? (looksJson ? "json" : "text") : "none",
      content: bodyContent,
      formItems: [],
    },
    auth,
  };
}
