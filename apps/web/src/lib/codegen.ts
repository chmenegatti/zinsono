import type { PreparedRequest } from "./prepare";

function shellQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

export function toCurl(p: PreparedRequest): string {
  const parts = [`curl ${shellQuote(p.url)}`];
  if (p.method !== "GET") parts.push(`  -X ${p.method}`);
  for (const h of p.headers) {
    parts.push(`  -H ${shellQuote(`${h.name}: ${h.value}`)}`);
  }
  if (p.body != null && p.body !== "") {
    parts.push(`  --data ${shellQuote(p.body)}`);
  }
  return parts.join(" \\\n");
}

export function toFetch(p: PreparedRequest): string {
  const headers: Record<string, string> = {};
  for (const h of p.headers) headers[h.name] = h.value;
  const init: Record<string, unknown> = { method: p.method };
  if (p.headers.length) init.headers = headers;
  if (p.body != null && p.body !== "") init.body = p.body;
  const initStr = JSON.stringify(init, null, 2)
    .split("\n")
    .map((l, i) => (i === 0 ? l : "  " + l))
    .join("\n");
  return `const res = await fetch(${JSON.stringify(p.url)}, ${initStr});
const data = await res.text();
console.log(res.status, data);`;
}
