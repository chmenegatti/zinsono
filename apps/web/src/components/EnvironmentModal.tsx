import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Environment } from "@/db";
import { useUiStore } from "@/lib/store";
import {
  buildVarMap,
  createSubEnv,
  deleteEnv,
  ensureBaseEnv,
  updateEnv,
} from "@/lib/env";
import { METHOD_ABBR } from "@/lib/methods";
import type { ResponseTag } from "@/lib/template";
import { KeyValueEditor } from "./KeyValueEditor";
import { VariableModal } from "./VariableModal";
import { EditTagModal } from "./EditTagModal";

export function EnvironmentModal() {
  const open = useUiStore((s) => s.envModalOpen);
  const setOpen = useUiStore((s) => s.setEnvModalOpen);
  const workspaceId = useUiStore((s) => s.activeWorkspaceId);

  const envs =
    useLiveQuery(
      () =>
        workspaceId
          ? db.environments.where("workspaceId").equals(workspaceId).toArray()
          : Promise.resolve<Environment[]>([]),
      [workspaceId],
    ) ?? [];
  const base = envs.find((e) => e.isBase);
  const subs = envs.filter((e) => !e.isBase).sort((a, b) => a.sortKey - b.sortKey);
  const ordered = base ? [base, ...subs] : subs;

  const [selId, setSelId] = useState<string | null>(null);
  const selected = envs.find((e) => e.id === selId) ?? base ?? null;

  // Modais de variável / tag disparados pelas pills e autocomplete
  const [varModal, setVarModal] = useState<string | null>(null);
  const [tagModal, setTagModal] = useState<
    { tag: ResponseTag | null; replace: (encoded: string) => void } | null
  >(null);

  const reqNames =
    useLiveQuery(
      async () => {
        if (!workspaceId) return {};
        const all = await db.requests
          .where("workspaceId")
          .equals(workspaceId)
          .toArray();
        return Object.fromEntries(
          all.map((r) => [r.id, `${METHOD_ABBR[r.method]} ${r.name}`]),
        );
      },
      [workspaceId],
    ) ?? {};

  const tagLabel = (tag: ResponseTag) => {
    const name = reqNames[tag.requestId] ?? "resposta";
    const jp = tag.jsonpath.replace(/^\$\.?/, "");
    return jp ? `${name} · ${jp}` : name;
  };

  // Vars disponíveis pra autocomplete/pills dentro de um valor de environment:
  // base + o environment selecionado.
  const envVars = buildVarMap(
    envs,
    selected && !selected.isBase ? selected.id : null,
  );

  const templateCtx = {
    vars: envVars,
    tagLabel,
    openVar: (name: string) => setVarModal(name),
    openTag: (tag: ResponseTag | null, replace: (e: string) => void) =>
      setTagModal({ tag, replace }),
  };

  useEffect(() => {
    if (open && workspaceId) void ensureBaseEnv(workspaceId);
  }, [open, workspaceId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    if (open) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  if (!open || !workspaceId) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50"
      onClick={() => setOpen(false)}
    >
      <div
        className="flex h-[70vh] w-[min(760px,90vw)] flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-11 shrink-0 items-center justify-between border-b border-border px-4">
          <span className="text-[13px] font-semibold">Environments</span>
          <button
            onClick={() => setOpen(false)}
            className="rounded p-1 text-muted hover:bg-surface-2 hover:text-fg"
          >
            ✕
          </button>
        </div>

        <div className="flex min-h-0 flex-1">
          {/* Lista */}
          <div className="flex w-52 shrink-0 flex-col border-r border-border">
            <div className="flex-1 overflow-y-auto py-1">
              {ordered.map((e) => (
                <button
                  key={e.id}
                  onClick={() => setSelId(e.id)}
                  className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] ${
                    selected?.id === e.id ? "bg-surface-2" : "hover:bg-surface-2/50"
                  }`}
                >
                  <span
                    className="inline-block size-2 shrink-0 rounded-full"
                    style={{
                      background: e.isBase ? "var(--muted)" : e.color ?? "var(--accent)",
                    }}
                  />
                  <span className="truncate">{e.name}</span>
                  {e.isBase && (
                    <span className="ml-auto text-[10px] text-muted">base</span>
                  )}
                </button>
              ))}
            </div>
            <button
              onClick={async () => {
                const id = await createSubEnv(workspaceId);
                setSelId(id);
              }}
              className="shrink-0 border-t border-border px-3 py-2 text-left text-[12px] text-muted hover:bg-surface-2 hover:text-fg"
            >
              ＋ Novo environment
            </button>
          </div>

          {/* Editor */}
          <div className="flex min-w-0 flex-1 flex-col">
            {selected ? (
              <>
                <div className="flex shrink-0 items-center gap-2 border-b border-border px-3 py-2">
                  {!selected.isBase && (
                    <input
                      type="color"
                      value={selected.color ?? "#7c5fd3"}
                      onChange={(e) =>
                        void updateEnv(selected.id, { color: e.target.value })
                      }
                      className="size-6 shrink-0 cursor-pointer rounded border-0 bg-transparent"
                      title="Cor"
                    />
                  )}
                  <input
                    value={selected.name}
                    disabled={selected.isBase}
                    onChange={(e) =>
                      void updateEnv(selected.id, { name: e.target.value })
                    }
                    className="flex-1 rounded bg-surface-2 px-2 py-1 text-[13px] font-semibold outline-none focus:ring-1 focus:ring-accent disabled:opacity-70"
                  />
                  {!selected.isBase && (
                    <button
                      onClick={() => {
                        const id = selected.id;
                        if (useUiStore.getState().activeEnvByWorkspace[workspaceId] === id)
                          useUiStore.getState().setActiveEnv(workspaceId, null);
                        void deleteEnv(id);
                        setSelId(base?.id ?? null);
                      }}
                      className="shrink-0 rounded px-2 py-1 text-[12px] text-danger hover:bg-danger/10"
                    >
                      Excluir
                    </button>
                  )}
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto">
                  <KeyValueEditor
                    items={selected.vars}
                    onChange={(vars) => void updateEnv(selected.id, { vars })}
                    namePlaceholder="variável"
                    template={templateCtx}
                  />
                  <p className="px-3 py-2 text-[11px] text-muted">
                    Use no request como{" "}
                    <code className="rounded bg-surface-2 px-1 font-mono text-accent">
                      {"{{ nome }}"}
                    </code>
                    . Base aplica a todos; o environment ativo sobrescreve.
                  </p>
                </div>
              </>
            ) : (
              <div className="flex flex-1 items-center justify-center text-[12px] text-muted">
                Selecione um environment
              </div>
            )}
          </div>
        </div>
      </div>

      <VariableModal
        name={varModal}
        workspaceId={workspaceId}
        onClose={() => setVarModal(null)}
      />
      <EditTagModal
        open={tagModal !== null}
        workspaceId={workspaceId}
        initial={tagModal?.tag ?? null}
        onClose={() => setTagModal(null)}
        onDone={(encoded) => tagModal?.replace(encoded)}
      />
    </div>
  );
}
