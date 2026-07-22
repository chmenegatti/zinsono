export type VarMap = Record<string, string>;

const TOKEN = /\{\{\s*([\w.-]+)\s*\}\}/g;

/** Substitui {{ var }} pelos valores; tokens desconhecidos ficam literais. */
export function resolveTemplate(input: string, vars: VarMap): string {
  return input.replace(TOKEN, (whole, name: string) =>
    name in vars ? vars[name] : whole,
  );
}

export interface TokenSpan {
  from: number;
  to: number;
  name: string;
  resolved: boolean;
}

/** Localiza tokens {{ }} num texto, marcando resolvidos/não-resolvidos. */
export function findTokens(input: string, vars: VarMap): TokenSpan[] {
  const spans: TokenSpan[] = [];
  for (const m of input.matchAll(TOKEN)) {
    const name = m[1];
    spans.push({
      from: m.index,
      to: m.index + m[0].length,
      name,
      resolved: name in vars,
    });
  }
  return spans;
}
