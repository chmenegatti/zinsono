import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type ResponseModel } from "@/db";
import {
  b64ToText,
  formatMs,
  formatSize,
  headerValue,
  statusColor,
  tryPrettyJson,
} from "@/lib/format";
import { useUiStore } from "@/lib/store";
import { Tabs } from "./Tabs";
import { CodeEditor, type EditorLang } from "./CodeEditor";

const TABS = ["Preview", "Headers", "Cookies", "Timeline"];

export function ResponsePane() {
  const selectedId = useUiStore((s) => s.selectedRequestId);
  if (!selectedId) {
    return (
      <div className="flex h-full flex-col items-center justify-center border-l border-border text-[12px] text-muted">
        Selecione uma request
      </div>
    );
  }
  return <ResponseView key={selectedId} requestId={selectedId} />;
}

function ResponseView({ requestId }: { requestId: string }) {
  const responses = useLiveQuery(
    async () => {
      const arr = await db.responses.where("requestId").equals(requestId).toArray();
      return arr.sort((a, b) => b.executedAt - a.executedAt);
    },
    [requestId],
  );
  const sending = useUiStore((s) => !!s.sending[requestId]);
  const error = useUiStore((s) => s.sendError[requestId] ?? null);
  const [tab, setTab] = useState("Preview");
  const [viewId, setViewId] = useState<string | null>(null);

  const current =
    (viewId ? responses?.find((r) => r.id === viewId) : undefined) ??
    responses?.[0];

  return (
    <div className="flex h-full flex-col border-l border-border">
      {/* Barra de status */}
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border px-3 text-[12px]">
        {current ? (
          <>
            <span
              className="rounded px-2 py-0.5 font-mono font-bold text-white"
              style={{ background: statusColor(current.status) }}
            >
              {current.status} {current.statusText}
            </span>
            <span className="text-muted">{formatMs(current.timings.total)}</span>
            <span className="text-muted">{formatSize(current.size)}</span>
          </>
        ) : (
          <span className="text-muted">
            {sending ? "Enviando…" : "Sem resposta ainda"}
          </span>
        )}
        {responses && responses.length > 1 && current && (
          <select
            value={current.id}
            onChange={(e) => setViewId(e.target.value)}
            className="ml-auto max-w-40 cursor-pointer appearance-none rounded bg-surface-2 px-2 py-0.5 text-[11px] text-muted outline-none"
            title="Histórico de respostas"
          >
            {responses.map((r) => (
              <option key={r.id} value={r.id}>
                {r.status} · {new Date(r.executedAt).toLocaleTimeString()}
              </option>
            ))}
          </select>
        )}
      </div>

      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      <div className="relative min-h-0 flex-1">
        {sending ? (
          <div className="flex h-full items-center justify-center text-[12px] text-muted">
            <span className="animate-pulse">Enviando…</span>
          </div>
        ) : error ? (
          <div className="p-4">
            <div className="rounded border border-danger/40 bg-danger/10 p-3 font-mono text-[12px] text-danger">
              {error}
            </div>
          </div>
        ) : !current ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-muted">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" opacity="0.4">
              <path
                d="M5 12h14M13 6l6 6-6 6"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span className="text-[12px]">Ctrl+Enter pra enviar</span>
          </div>
        ) : tab === "Preview" ? (
          <Preview resp={current} />
        ) : tab === "Headers" ? (
          <HeadersTable headers={current.headers} />
        ) : tab === "Cookies" ? (
          <CookiesTable headers={current.headers} />
        ) : (
          <Timeline resp={current} />
        )}
      </div>
    </div>
  );
}

function Preview({ resp }: { resp: ResponseModel }) {
  const [raw, setRaw] = useState(false);
  const ct = headerValue(resp.headers, "content-type") ?? "";

  const view = useMemo(() => {
    if (resp.size === 0) return { kind: "empty" as const, text: "" };
    if (ct.startsWith("image/")) return { kind: "image" as const, text: "" };
    if (resp.size > 5 * 1024 * 1024) return { kind: "too-big" as const, text: "" };
    const text = b64ToText(resp.bodyBase64);
    if (!raw) {
      if (ct.includes("json")) {
        const pretty = tryPrettyJson(text);
        if (pretty) return { kind: "code" as const, text: pretty };
      }
      if (ct.includes("html")) return { kind: "html" as const, text };
    }
    return { kind: "code" as const, text };
  }, [resp, ct, raw]);

  if (view.kind === "empty")
    return (
      <div className="flex h-full items-center justify-center text-[12px] text-muted">
        Sem conteúdo
      </div>
    );
  if (view.kind === "too-big")
    return (
      <div className="flex h-full items-center justify-center text-[12px] text-muted">
        Resposta grande demais pra exibir ({formatSize(resp.size)})
      </div>
    );
  if (view.kind === "image")
    return (
      <div className="h-full overflow-auto p-3">
        <img
          src={`data:${ct};base64,${resp.bodyBase64}`}
          alt="resposta"
          className="max-w-full"
        />
      </div>
    );

  const lang: EditorLang = ct.includes("json")
    ? "json"
    : ct.includes("html") || ct.includes("xml")
      ? "html"
      : "text";

  return (
    <div className="h-full">
      {(ct.includes("json") || ct.includes("html")) && (
        <button
          onClick={() => setRaw((v) => !v)}
          className="absolute right-2 top-2 z-10 rounded bg-surface-2 px-2 py-0.5 text-[11px] text-muted hover:text-fg"
        >
          {raw ? "Pretty" : "Raw"}
        </button>
      )}
      {view.kind === "html" ? (
        <iframe
          sandbox=""
          srcDoc={view.text}
          title="preview"
          className="h-full w-full border-0 bg-white"
        />
      ) : (
        // Editor read-only: syntax highlight que segue o tema + tamanho de fonte
        <CodeEditor
          key={`${resp.id}:${raw}`}
          value={view.text}
          onChange={() => {}}
          language={lang}
          vars={EMPTY_VARS}
          readOnly
        />
      )}
    </div>
  );
}

const EMPTY_VARS = {};

function HeadersTable({ headers }: { headers: [string, string][] }) {
  return (
    <div className="h-full overflow-auto p-2">
      <table className="w-full text-[12px]">
        <tbody>
          {headers.map(([k, v], i) => (
            <tr key={i} className="border-b border-border/50 align-top">
              <td className="whitespace-nowrap py-1 pr-3 font-mono text-accent">
                {k}
              </td>
              <td className="break-all py-1 font-mono text-fg/90">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CookiesTable({ headers }: { headers: [string, string][] }) {
  const cookies = headers
    .filter(([k]) => k.toLowerCase() === "set-cookie")
    .map(([, v]) => {
      const [pair, ...attrs] = v.split(";");
      const eq = pair.indexOf("=");
      return {
        name: eq >= 0 ? pair.slice(0, eq).trim() : pair.trim(),
        value: eq >= 0 ? pair.slice(eq + 1).trim() : "",
        attrs: attrs.join(";").trim(),
      };
    });

  if (cookies.length === 0)
    return (
      <div className="flex h-full items-center justify-center text-[12px] text-muted">
        Sem cookies na resposta
      </div>
    );

  return (
    <div className="h-full overflow-auto p-2">
      <table className="w-full text-[12px]">
        <thead>
          <tr className="border-b border-border text-left text-muted">
            <th className="py-1 pr-3 font-medium">Nome</th>
            <th className="py-1 pr-3 font-medium">Valor</th>
            <th className="py-1 font-medium">Atributos</th>
          </tr>
        </thead>
        <tbody>
          {cookies.map((c, i) => (
            <tr key={i} className="border-b border-border/50 align-top">
              <td className="whitespace-nowrap py-1 pr-3 font-mono text-accent">
                {c.name}
              </td>
              <td className="break-all py-1 pr-3 font-mono">{c.value}</td>
              <td className="break-all py-1 font-mono text-muted">{c.attrs}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Timeline({ resp }: { resp: ResponseModel }) {
  const t = resp.timings;
  const rows: { label: string; value: number }[] = [];
  if (t.connect !== undefined) rows.push({ label: "Conexão", value: t.connect });
  rows.push({ label: "TTFB", value: t.ttfb });
  rows.push({ label: "Download", value: t.download });

  return (
    <div className="h-full overflow-auto p-4">
      <div className="flex flex-col gap-3">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center gap-3 text-[12px]">
            <span className="w-20 shrink-0 text-muted">{r.label}</span>
            <div className="h-3 flex-1 rounded-sm bg-surface-2">
              <div
                className="h-full rounded-sm bg-accent"
                style={{
                  width: `${Math.max(1, (r.value / t.total) * 100)}%`,
                }}
              />
            </div>
            <span className="w-16 shrink-0 text-right font-mono">
              {formatMs(r.value)}
            </span>
          </div>
        ))}
        <div className="mt-1 flex items-center gap-3 border-t border-border pt-2 text-[12px] font-semibold">
          <span className="w-20 shrink-0">Total</span>
          <div className="flex-1" />
          <span className="w-16 shrink-0 text-right font-mono">
            {formatMs(t.total)}
          </span>
        </div>
      </div>
    </div>
  );
}
