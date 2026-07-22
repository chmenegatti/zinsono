import { useEffect } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Environment } from "@/db";
import { useUiStore } from "@/lib/store";
import { updateEnv } from "@/lib/env";
import { buildVarMap } from "@/lib/env";

export function VariableModal({
  name,
  workspaceId,
  onClose,
}: {
  name: string | null;
  workspaceId: string;
  onClose: () => void;
}) {
  const setEnvModalOpen = useUiStore((s) => s.setEnvModalOpen);
  const activeSubId = useUiStore(
    (s) => s.activeEnvByWorkspace[workspaceId] ?? null,
  );
  const setActiveEnv = useUiStore((s) => s.setActiveEnv);

  const envs =
    useLiveQuery(
      () =>
        db.environments.where("workspaceId").equals(workspaceId).toArray(),
      [workspaceId],
    ) ?? [];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (name) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [name, onClose]);

  if (!name) return null;

  const ordered = [...envs].sort((a, b) =>
    a.isBase ? -1 : b.isBase ? 1 : a.sortKey - b.sortKey,
  );
  const resolved = buildVarMap(envs, activeSubId)[name];
  const defined = resolved !== undefined;

  const valueOf = (env: Environment) =>
    env.vars.find((v) => v.name.trim() === name && v.enabled)?.value;

  const setValue = (env: Environment, value: string) => {
    const vars = env.vars.slice();
    const idx = vars.findIndex((v) => v.name.trim() === name);
    if (idx >= 0) vars[idx] = { ...vars[idx], value };
    else
      vars.push({ id: crypto.randomUUID(), name, value, enabled: true });
    void updateEnv(env.id, { vars });
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center bg-black/50"
      onClick={onClose}
    >
      <div
        className="flex w-[min(560px,92vw)] flex-col gap-3 rounded-lg border border-border bg-surface p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="rounded bg-accent/25 px-1.5 py-0.5 font-mono text-[12px] font-semibold text-accent">
              {"{{ "}
              {name}
              {" }}"}
            </span>
          </div>
          <button
            onClick={onClose}
            className="rounded p-1 text-muted hover:bg-surface-2 hover:text-fg"
          >
            ✕
          </button>
        </div>

        {/* valor resolvido atual */}
        <div className="rounded border border-border bg-bg p-2">
          <div className="mb-0.5 text-[10px] uppercase tracking-wide text-muted">
            Valor atual
          </div>
          {defined ? (
            <div className="break-all font-mono text-[13px] text-fg">
              {resolved || <span className="text-muted">(vazio)</span>}
            </div>
          ) : (
            <div className="text-[12px] text-danger">
              Variável não definida em nenhum environment
            </div>
          )}
        </div>

        {/* valores por environment (troca + edição) */}
        <div>
          <div className="mb-1 text-[10px] uppercase tracking-wide text-muted">
            Por environment
          </div>
          <div className="flex flex-col gap-1">
            {ordered.map((env) => {
              const isActiveSource = env.isBase
                ? !ordered.some(
                    (e) => e.id === activeSubId && valueOf(e) !== undefined,
                  ) && valueOf(env) !== undefined
                : env.id === activeSubId;
              return (
                <div
                  key={env.id}
                  className="flex items-center gap-2 rounded border border-border px-2 py-1"
                >
                  <button
                    onClick={() =>
                      !env.isBase && setActiveEnv(workspaceId, env.id)
                    }
                    title={env.isBase ? "Base (sempre aplica)" : "Ativar este environment"}
                    className="flex w-32 shrink-0 items-center gap-1.5 text-left text-[12px]"
                  >
                    <span
                      className="inline-block size-2 shrink-0 rounded-full"
                      style={{
                        background: env.isBase
                          ? "var(--muted)"
                          : env.color ?? "var(--accent)",
                      }}
                    />
                    <span className="truncate">{env.name}</span>
                    {isActiveSource && (
                      <span className="text-accent" title="ativo">
                        ●
                      </span>
                    )}
                  </button>
                  <input
                    value={valueOf(env) ?? ""}
                    onChange={(e) => setValue(env, e.target.value)}
                    placeholder={env.isBase ? "definir na base…" : "sem valor"}
                    spellCheck={false}
                    className="min-w-0 flex-1 rounded bg-surface-2 px-2 py-1 font-mono text-[12px] outline-none focus:ring-1 focus:ring-accent"
                  />
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex justify-between">
          <button
            onClick={() => {
              onClose();
              setEnvModalOpen(true);
            }}
            className="text-[12px] text-muted hover:text-fg"
          >
            Abrir editor de environments →
          </button>
          <button
            onClick={onClose}
            className="rounded bg-accent px-4 py-1.5 text-[12px] font-semibold text-accent-fg hover:opacity-90"
          >
            Concluído
          </button>
        </div>
      </div>
    </div>
  );
}
