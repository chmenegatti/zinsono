import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/db";
import { useUiStore } from "@/lib/store";

export function EnvironmentSelector({ workspaceId }: { workspaceId: string }) {
  const envs =
    useLiveQuery(
      () => db.environments.where("workspaceId").equals(workspaceId).toArray(),
      [workspaceId],
    ) ?? [];
  const subs = envs
    .filter((e) => !e.isBase)
    .sort((a, b) => a.sortKey - b.sortKey);
  const activeId = useUiStore((s) => s.activeEnvByWorkspace[workspaceId] ?? null);
  const setActiveEnv = useUiStore((s) => s.setActiveEnv);
  const openModal = useUiStore((s) => s.setEnvModalOpen);
  const active = subs.find((e) => e.id === activeId);
  const [open, setOpen] = useState(false);

  return (
    <div className="relative flex-1">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-[12px] text-muted hover:bg-surface-2 hover:text-fg"
      >
        <span
          className="inline-block size-2 shrink-0 rounded-full"
          style={{ background: active?.color ?? "var(--muted)" }}
        />
        <span className="truncate">{active?.name ?? "No Environment"}</span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 16 16"
          fill="none"
          className="ml-auto shrink-0"
        >
          <path
            d="M4 6l4 4 4-4"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute left-0 right-0 top-9 z-50 rounded-md border border-border bg-surface py-1 shadow-xl">
            <button
              onClick={() => {
                setActiveEnv(workspaceId, null);
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] hover:bg-surface-2"
            >
              <span className="w-3 text-accent">{!activeId ? "✓" : ""}</span>
              <span
                className="inline-block size-2 rounded-full"
                style={{ background: "var(--muted)" }}
              />
              No Environment
            </button>
            {subs.map((e) => (
              <button
                key={e.id}
                onClick={() => {
                  setActiveEnv(workspaceId, e.id);
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] hover:bg-surface-2"
              >
                <span className="w-3 text-accent">
                  {activeId === e.id ? "✓" : ""}
                </span>
                <span
                  className="inline-block size-2 rounded-full"
                  style={{ background: e.color ?? "var(--muted)" }}
                />
                <span className="truncate">{e.name}</span>
              </button>
            ))}
            <div className="my-1 border-t border-border" />
            <button
              onClick={() => {
                setOpen(false);
                openModal(true);
              }}
              className="block w-full px-3 py-1.5 text-left text-[12px] hover:bg-surface-2"
            >
              Gerenciar environments…
            </button>
          </div>
        </>
      )}
    </div>
  );
}
