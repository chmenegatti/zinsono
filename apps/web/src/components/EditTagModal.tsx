import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/db";
import { METHOD_ABBR } from "@/lib/methods";
import { jsonPath } from "@/lib/jsonpath";
import { b64ToText } from "@/lib/format";
import {
  encodeResponseTag,
  type ResponseTag,
  type TriggerBehavior,
} from "@/lib/template";

const TRIGGERS: { value: TriggerBehavior; label: string }[] = [
  { value: "no-history", label: "No history — envia só se não houver resposta salva" },
  { value: "always", label: "Always — sempre reenvia a request referenciada" },
  { value: "never", label: "Never — usa apenas a resposta já salva" },
];

export function EditTagModal({
  open,
  workspaceId,
  initial,
  excludeRequestId,
  onClose,
  onDone,
}: {
  open: boolean;
  workspaceId: string;
  initial: ResponseTag | null;
  excludeRequestId?: string;
  onClose: () => void;
  onDone: (encoded: string) => void;
}) {
  const requests =
    useLiveQuery(
      () =>
        db.requests.where("workspaceId").equals(workspaceId).toArray(),
      [workspaceId],
    ) ?? [];

  const [requestId, setRequestId] = useState("");
  const [jsonpath, setJsonpath] = useState("$");
  const [trigger, setTrigger] = useState<TriggerBehavior>("no-history");
  const [preview, setPreview] = useState<string>("");
  const [previewErr, setPreviewErr] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setRequestId(initial?.requestId ?? "");
      setJsonpath(initial?.jsonpath ?? "$");
      setTrigger(initial?.trigger ?? "no-history");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (open) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // preview: lê a última resposta salva da request e aplica o JSONPath
  useEffect(() => {
    let alive = true;
    setPreviewErr(null);
    setPreview("");
    if (!open || !requestId) return;
    void (async () => {
      const arr = await db.responses.where("requestId").equals(requestId).toArray();
      if (!alive) return;
      if (!arr.length) {
        setPreviewErr("Sem resposta salva — rode a request referenciada uma vez.");
        return;
      }
      const latest = arr.sort((a, b) => b.executedAt - a.executedAt)[0];
      let body: unknown;
      try {
        body = JSON.parse(b64ToText(latest.bodyBase64));
      } catch {
        body = b64ToText(latest.bodyBase64);
      }
      const v = jsonPath(body, jsonpath);
      if (v == null) {
        setPreviewErr("JSONPath não encontrou valor.");
        return;
      }
      setPreview(typeof v === "string" ? v : JSON.stringify(v));
    })();
    return () => {
      alive = false;
    };
  }, [open, requestId, jsonpath]);

  if (!open) return null;

  const candidates = requests.filter((r) => r.id !== excludeRequestId);

  const done = () => {
    if (!requestId) return;
    onDone(encodeResponseTag({ requestId, jsonpath: jsonpath || "$", trigger }));
    onClose();
  };

  const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
    <div>
      <div className="mb-1 text-[12px] font-semibold">{label}</div>
      {children}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center bg-black/50"
      onClick={onClose}
    >
      <div
        className="flex w-[min(620px,92vw)] flex-col gap-4 rounded-lg border border-border bg-surface p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <span className="text-[14px] font-semibold">
            {initial ? "Editar tag" : "Inserir tag de resposta"}
          </span>
          <button
            onClick={onClose}
            className="rounded p-1 text-muted hover:bg-surface-2 hover:text-fg"
          >
            ✕
          </button>
        </div>

        <Row label="Função">
          <div className="rounded border border-border bg-bg px-3 py-2 text-[12px] text-muted">
            Response — referencia valores da resposta de outra request
          </div>
        </Row>

        <Row label="Request referenciada">
          <select
            value={requestId}
            onChange={(e) => setRequestId(e.target.value)}
            className="w-full cursor-pointer rounded border border-border bg-bg px-3 py-2 text-[12px] outline-none focus:ring-1 focus:ring-accent"
          >
            <option value="">— selecione —</option>
            {candidates.map((r) => (
              <option key={r.id} value={r.id}>
                [{METHOD_ABBR[r.method]}] {r.name || r.url || "sem nome"}
              </option>
            ))}
          </select>
        </Row>

        <Row label="Filtro (JSONPath)">
          <input
            value={jsonpath}
            onChange={(e) => setJsonpath(e.target.value)}
            placeholder="$.access_token"
            spellCheck={false}
            className="w-full rounded border border-border bg-bg px-3 py-2 font-mono text-[12px] outline-none focus:ring-1 focus:ring-accent"
          />
        </Row>

        <Row label="Comportamento (Trigger)">
          <select
            value={trigger}
            onChange={(e) => setTrigger(e.target.value as TriggerBehavior)}
            className="w-full cursor-pointer rounded border border-border bg-bg px-3 py-2 text-[12px] outline-none focus:ring-1 focus:ring-accent"
          >
            {TRIGGERS.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </Row>

        <Row label="Preview">
          {previewErr ? (
            <div className="rounded border border-warning/40 bg-warning/10 px-3 py-2 text-[12px] text-warning">
              {previewErr}
            </div>
          ) : (
            <div className="break-all rounded border border-border bg-bg px-3 py-2 font-mono text-[12px]">
              {preview || <span className="text-muted">—</span>}
            </div>
          )}
        </Row>

        <div className="flex justify-end gap-2">
          <button
            onClick={onClose}
            className="rounded px-4 py-1.5 text-[12px] text-muted hover:text-fg"
          >
            Cancelar
          </button>
          <button
            onClick={done}
            disabled={!requestId}
            className="rounded bg-accent px-4 py-1.5 text-[12px] font-semibold text-accent-fg hover:opacity-90 disabled:opacity-50"
          >
            Concluído
          </button>
        </div>
      </div>
    </div>
  );
}
