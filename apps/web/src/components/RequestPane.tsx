import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { HTTP_METHODS, type HttpMethod } from "@zinsono/shared";
import { db, type RequestModel } from "@/db";
import { METHOD_COLORS } from "@/lib/methods";
import { useUiStore } from "@/lib/store";
import { createRequest, updateRequest } from "@/lib/actions";
import { sendRequest } from "@/lib/send";
import { useVarMap } from "@/lib/useVarMap";
import { METHOD_ABBR } from "@/lib/methods";
import type { ResponseTag } from "@/lib/template";
import { AuthTab, BodyTab, KvTab } from "./RequestTabs";
import { TemplateInput, type PillClick } from "./TemplateInput";
import { VariableModal } from "./VariableModal";
import { EditTagModal } from "./EditTagModal";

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

  const [varModal, setVarModal] = useState<string | null>(null);
  const [tagModal, setTagModal] = useState<
    { tag: ResponseTag | null; replace: (encoded: string) => void } | null
  >(null);

  const openVar = (name: string) => setVarModal(name);
  const openTag = (tag: ResponseTag | null, replace: (e: string) => void) =>
    setTagModal({ tag, replace });

  // nomes das requests p/ rotular pills de response tag
  const reqNames = useLiveQuery(
    async () => {
      const all = await db.requests
        .where("workspaceId")
        .equals(request.workspaceId)
        .toArray();
      return Object.fromEntries(all.map((r) => [r.id, `${METHOD_ABBR[r.method]} ${r.name}`]));
    },
    [request.workspaceId],
  ) ?? {};

  const tagLabel = (tag: ResponseTag) => {
    const name = reqNames[tag.requestId] ?? "resposta";
    const jp = tag.jsonpath.replace(/^\$\.?/, "");
    return jp ? `${name} · ${jp}` : name;
  };

  const setUrlValue = (v: string) => {
    setUrl(v);
    void updateRequest(request.id, { url: v });
  };

  // onPill genérico: recebe o valor+setter do campo pra recortar o range
  const pillHandler =
    (value: string, setValue: (v: string) => void) => (p: PillClick) => {
      if (p.kind === "response") {
        openTag(p.tag ?? null, (enc) =>
          setValue(value.slice(0, p.from) + enc + value.slice(p.to)),
        );
      } else if (p.name) {
        openVar(p.name);
      }
    };

  const templateCtx = { vars, tagLabel, openVar, openTag };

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
        <div className="flex h-full flex-1 items-center overflow-hidden">
          <TemplateInput
            value={url}
            onChange={setUrlValue}
            onSubmit={() => void sendRequest(request)}
            vars={vars}
            tagLabel={tagLabel}
            onPill={pillHandler(url, setUrlValue)}
            onInsertTag={(apply) => openTag(null, apply)}
            placeholder="https://api.exemplo.com/v1/recurso"
          />
        </div>
        <button
          onClick={() =>
            openTag(null, (enc) => setUrlValue(url + enc))
          }
          title="Inserir tag de resposta (encadear requests)"
          className="shrink-0 rounded px-1.5 py-1 font-mono text-[13px] text-muted hover:bg-surface-2 hover:text-fg"
        >
          {"{ }"}
        </button>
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
        {tab === "Body" && (
          <BodyTab request={request} vars={vars} template={templateCtx} />
        )}
        {tab === "Auth" && <AuthTab request={request} />}
        {tab === "Query" && (
          <KvTab
            request={request}
            field="params"
            namePlaceholder="parâmetro"
            template={templateCtx}
          />
        )}
        {tab === "Headers" && (
          <KvTab
            request={request}
            field="headers"
            namePlaceholder="header"
            template={templateCtx}
          />
        )}
      </div>

      <VariableModal
        name={varModal}
        workspaceId={request.workspaceId}
        onClose={() => setVarModal(null)}
      />
      <EditTagModal
        open={tagModal !== null}
        workspaceId={request.workspaceId}
        initial={tagModal?.tag ?? null}
        excludeRequestId={request.id}
        onClose={() => setTagModal(null)}
        onDone={(encoded) => tagModal?.replace(encoded)}
      />
    </div>
  );
}
