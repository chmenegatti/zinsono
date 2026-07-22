export type VarMap = Record<string, string>;

const TOKEN_ANY = /\{\{\s*(.*?)\s*\}\}/g;

export type TokenKind = "var" | "response" | "invalid";

export type TriggerBehavior = "always" | "no-history" | "never";

export interface ResponseTag {
  requestId: string;
  jsonpath: string;
  trigger: TriggerBehavior;
}

/** Classifica o conteúdo de um token {{ ... }}. */
export function classifyToken(inner: string): {
  kind: TokenKind;
  name?: string;
  tag?: ResponseTag;
} {
  let t = inner.trim();
  // response tag: res|<requestId>|<jsonpath base64>|<trigger>
  if (t.startsWith("res|")) {
    const parts = t.split("|");
    if (parts.length >= 3 && parts[1]) {
      let jsonpath = "$";
      try {
        jsonpath = parts[2] ? atob(parts[2]) : "$";
      } catch {
        jsonpath = parts[2] || "$";
      }
      const trigger = (parts[3] as TriggerBehavior) || "no-history";
      return { kind: "response", tag: { requestId: parts[1], jsonpath, trigger } };
    }
    return { kind: "invalid" };
  }
  // Nunjucks (Insomnia): {{ _.name }} ou {{ _['name'] }} → name
  const nj =
    t.match(/^_\.\s*([\w.-]+)$/) ||
    t.match(/^_\[\s*['"]([^'"]+)['"]\s*\]$/);
  if (nj) t = nj[1];
  if (/^[\w.-]+$/.test(t)) return { kind: "var", name: t };
  return { kind: "invalid" };
}

/** Serializa uma response tag para dentro de {{ }} (jsonpath em base64 p/ evitar |). */
export function encodeResponseTag(tag: ResponseTag): string {
  const jp = btoa(tag.jsonpath);
  return `{{ res|${tag.requestId}|${jp}|${tag.trigger} }}`;
}

/** Substitui {{ var }} pelos valores; tokens desconhecidos/response/inválidos ficam literais. */
export function resolveTemplate(input: string, vars: VarMap): string {
  return input.replace(TOKEN_ANY, (whole, inner: string) => {
    const c = classifyToken(inner);
    if (c.kind === "var" && c.name! in vars) return vars[c.name!];
    return whole;
  });
}

export interface TokenSpan {
  from: number;
  to: number;
  inner: string;
  kind: TokenKind;
  name?: string;
  tag?: ResponseTag;
  resolved: boolean;
}

/** Localiza tokens {{ }} num texto, com tipo e estado de resolução. */
export function findTokens(input: string, vars: VarMap): TokenSpan[] {
  const spans: TokenSpan[] = [];
  for (const m of input.matchAll(TOKEN_ANY)) {
    const inner = m[1];
    const c = classifyToken(inner);
    const resolved =
      c.kind === "var" ? c.name! in vars : c.kind === "response";
    spans.push({
      from: m.index,
      to: m.index + m[0].length,
      inner,
      kind: c.kind,
      name: c.name,
      tag: c.tag,
      resolved,
    });
  }
  return spans;
}

/** Resolve valores de um mapa recursivamente (variável referenciando variável). */
export function resolveMapValues(map: VarMap): VarMap {
  const out: VarMap = {};
  const resolving = new Set<string>();

  const resolve = (name: string): string => {
    if (!(name in map)) return "";
    if (name in out) return out[name];
    if (resolving.has(name)) return map[name]; // ciclo: devolve cru
    resolving.add(name);
    const val = map[name].replace(TOKEN_ANY, (whole, inner: string) => {
      const c = classifyToken(inner);
      if (c.kind === "var" && c.name! in map) return resolve(c.name!);
      return whole;
    });
    resolving.delete(name);
    out[name] = val;
    return val;
  };

  for (const k of Object.keys(map)) resolve(k);
  return out;
}
