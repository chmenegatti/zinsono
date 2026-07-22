import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/db";
import { useUiStore } from "@/lib/store";
import {
  createWorkspace,
  deleteWorkspace,
  renameWorkspace,
} from "@/lib/actions";
import { exportWorkspace } from "@/lib/insomnia";
import { downloadJson } from "@/lib/download";
import { ImportModal } from "./ImportModal";

export function WorkspaceDropdown() {
  const workspaces =
    useLiveQuery(() => db.workspaces.orderBy("createdAt").toArray()) ?? [];
  const activeId = useUiStore((s) => s.activeWorkspaceId);
  const setActive = useUiStore((s) => s.setActiveWorkspace);
  const active = workspaces.find((w) => w.id === activeId);

  const [open, setOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [mode, setMode] = useState<"list" | "new" | "rename">("list");
  const [name, setName] = useState("");

  const doExport = async () => {
    if (!active) return;
    const data = await exportWorkspace(active.id);
    const slug = active.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    downloadJson(`${slug || "workspace"}.zinsono.json`, data);
  };

  const close = () => {
    setOpen(false);
    setMode("list");
    setName("");
  };

  const submit = () => {
    const t = name.trim();
    if (t) {
      if (mode === "new") void createWorkspace(t);
      else if (active) void renameWorkspace(active.id, t);
    }
    close();
  };

  return (
    <div className="relative shrink-0">
      <button
        onClick={() => (open ? close() : setOpen(true))}
        className="flex h-10 w-full items-center justify-between border-b border-border px-3 text-[13px] font-semibold hover:bg-surface-2"
      >
        <span className="truncate">{active?.name ?? "…"}</span>
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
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
          <div className="fixed inset-0 z-40" onClick={close} />
          <div className="absolute left-2 right-2 top-11 z-50 rounded-md border border-border bg-surface py-1 shadow-xl">
            {mode === "list" ? (
              <>
                {workspaces.map((w) => (
                  <button
                    key={w.id}
                    onClick={() => {
                      setActive(w.id);
                      close();
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] hover:bg-surface-2"
                  >
                    <span className="w-3 text-accent">
                      {w.id === activeId ? "✓" : ""}
                    </span>
                    <span className="truncate">{w.name}</span>
                  </button>
                ))}
                <div className="my-1 border-t border-border" />
                <button
                  onClick={() => {
                    setMode("new");
                    setName("");
                  }}
                  className="block w-full px-3 py-1.5 text-left text-[12px] hover:bg-surface-2"
                >
                  ＋ Novo workspace
                </button>
                <button
                  onClick={() => {
                    setMode("rename");
                    setName(active?.name ?? "");
                  }}
                  className="block w-full px-3 py-1.5 text-left text-[12px] hover:bg-surface-2"
                >
                  Renomear
                </button>
                <div className="my-1 border-t border-border" />
                <button
                  onClick={() => {
                    void doExport();
                    close();
                  }}
                  className="block w-full px-3 py-1.5 text-left text-[12px] hover:bg-surface-2"
                >
                  Exportar workspace…
                </button>
                <button
                  onClick={() => {
                    setImportOpen(true);
                    close();
                  }}
                  className="block w-full px-3 py-1.5 text-left text-[12px] hover:bg-surface-2"
                >
                  Importar (Insomnia / cURL)…
                </button>
                <button
                  onClick={() => {
                    useUiStore.getState().setCookieMgrOpen(true);
                    close();
                  }}
                  className="block w-full px-3 py-1.5 text-left text-[12px] hover:bg-surface-2"
                >
                  Cookies…
                </button>
                <div className="my-1 border-t border-border" />
                <button
                  onClick={() => {
                    if (
                      active &&
                      window.confirm(
                        `Excluir workspace "${active.name}" e tudo dentro dele?`,
                      )
                    ) {
                      void deleteWorkspace(active.id);
                    }
                    close();
                  }}
                  className="block w-full px-3 py-1.5 text-left text-[12px] text-danger hover:bg-surface-2"
                >
                  Excluir
                </button>
              </>
            ) : (
              <div className="p-2">
                <input
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") submit();
                    else if (e.key === "Escape") close();
                  }}
                  placeholder={
                    mode === "new" ? "Nome do workspace" : "Novo nome"
                  }
                  className="w-full rounded bg-surface-2 px-2 py-1 text-[12px] outline-none ring-1 ring-accent"
                />
              </div>
            )}
          </div>
        </>
      )}

      <ImportModal open={importOpen} onClose={() => setImportOpen(false)} />
    </div>
  );
}
