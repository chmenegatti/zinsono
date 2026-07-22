import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { HTTP_METHODS, type HttpMethod } from "@zinsono/shared";
import { db, type RequestModel } from "@/db";
import { METHOD_COLORS } from "@/lib/methods";
import { useUiStore } from "@/lib/store";
import { createRequest, updateRequest } from "@/lib/actions";
import { sendRequest } from "@/lib/send";
import { useVarMap } from "@/lib/useVarMap";
import { AuthTab, BodyTab, KvTab } from "./RequestTabs";

type TabId = "Body" | "Auth" | "Query" | "Headers";

export function RequestPane() {
  const selectedId = useUiStore((s) => s.selectedRequestId);
  const workspaceId = useUiStore((s) => s.activeWorkspaceId);
  const request = useLiveQuery(
    async () => (selectedId ? db.requests.get(selectedId) : undefined),
    [selectedId],
  );
  const vars = useVarMap(workspaceId);

  if (!selectedId || !request) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <span className="text-[12px] text-muted">
          Selecione uma request na sidebar
        </span>
        {workspaceId && (
          <button
            onClick={() => void createRequest(workspaceId, null)}
            className="rounded bg-surface-2 px-3 py-1.5 text-[12px] hover:bg-accent hover:text-accent-fg"
          >
            ＋ Nova request
          </button>
        )}
      </div>
    );
  }

  return <RequestEditor key={request.id} request={request} vars={vars} />;
}

function Badge({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span className="ml-1 rounded-full bg-accent/25 px-1.5 text-[10px] font-semibold text-accent">
      {n}
    </span>
  );
}

function RequestEditor({
  request,
  vars,
}: {
  request: RequestModel;
  vars: ReturnType<typeof useVarMap>;
}) {
  const [url, setUrl] = useState(request.url);
  const [tab, setTab] = useState<TabId>("Body");
  const sending = useUiStore((s) => !!s.sending[request.id]);

  const paramCount = request.params.filter((p) => p.enabled && p.name).length;
  const headerCount = request.headers.filter((h) => h.enabled && h.name).length;
  const bodyOn = request.body.type !== "none";
  const authOn = request.auth.type !== "none";

  const tabs: { id: TabId; label: string; badge?: number; dot?: boolean }[] = [
    { id: "Body", label: "Body", dot: bodyOn },
    { id: "Auth", label: "Auth", dot: authOn },
    { id: "Query", label: "Query", badge: paramCount },
    { id: "Headers", label: "Headers", badge: headerCount },
  ];

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-10 shrink-0 items-center border-b border-border">
        <select
          value={request.method}
          onChange={(e) =>
            void updateRequest(request.id, {
              method: e.target.value as HttpMethod,
            })
          }
          style={{ color: METHOD_COLORS[request.method] }}
          className="h-full cursor-pointer appearance-none bg-transparent pl-3 pr-2 text-[12px] font-bold outline-none"
        >
          {HTTP_METHODS.map((m) => (
            <option key={m} value={m} style={{ color: METHOD_COLORS[m] }}>
              {m}
            </option>
          ))}
        </select>
        <input
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            void updateRequest(request.id, { url: e.target.value });
          }}
          placeholder="https://api.exemplo.com/v1/recurso"
          spellCheck={false}
          className="h-full flex-1 bg-transparent px-2 font-mono text-[12px] outline-none placeholder:text-muted"
        />
        <button
          onClick={() => void sendRequest(request)}
          disabled={sending}
          className="mx-2 rounded bg-accent px-4 py-1.5 text-[12px] font-semibold text-accent-fg hover:opacity-90 disabled:opacity-50"
          title="Enviar (Ctrl+Enter)"
        >
          {sending ? "…" : "Send"}
        </button>
      </div>

      {/* Abas com badges */}
      <div className="flex h-9 shrink-0 items-end border-b border-border px-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`-mb-px flex items-center border-b-2 px-3 py-1.5 text-[12px] transition-colors ${
              t.id === tab
                ? "border-accent text-fg"
                : "border-transparent text-muted hover:text-fg"
            }`}
          >
            {t.label}
            {t.badge !== undefined && <Badge n={t.badge} />}
            {t.dot && (
              <span className="ml-1 inline-block size-1.5 rounded-full bg-accent" />
            )}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1">
        {tab === "Body" && <BodyTab request={request} vars={vars} />}
        {tab === "Auth" && <AuthTab request={request} />}
        {tab === "Query" && (
          <KvTab request={request} field="params" namePlaceholder="parâmetro" />
        )}
        {tab === "Headers" && (
          <KvTab request={request} field="headers" namePlaceholder="header" />
        )}
      </div>
    </div>
  );
}
