import { useState } from "react";
import { useUiStore } from "@/lib/store";
import { createFolder, createRequest } from "@/lib/actions";
import { WorkspaceDropdown } from "./WorkspaceDropdown";
import { SidebarTree } from "./SidebarTree";
import { EnvironmentSelector } from "./EnvironmentSelector";
import { ThemePicker } from "./ThemePicker";
import { FontSettings } from "./FontSettings";
import { useContextMenu } from "./ContextMenu";

export function Sidebar() {
  const workspaceId = useUiStore((s) => s.activeWorkspaceId);
  const openMenu = useContextMenu();
  const [filter, setFilter] = useState("");

  return (
    <div className="flex h-full flex-col bg-surface">
      <WorkspaceDropdown />

      {/* Environment + tema */}
      <div className="flex shrink-0 items-center gap-1 border-b border-border px-2 py-1.5">
        {workspaceId && <EnvironmentSelector workspaceId={workspaceId} />}
        <FontSettings />
        <ThemePicker />
      </div>

      {/* Filtro + criar */}
      <div className="flex shrink-0 items-center gap-1 border-b border-border p-2">
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filtrar"
          className="w-full min-w-0 flex-1 rounded bg-surface-2 px-2 py-1 text-[12px] outline-none placeholder:text-muted focus:ring-1 focus:ring-accent"
        />
        <button
          title="Criar (Ctrl+Alt+N)"
          onClick={(e) => {
            if (!workspaceId) return;
            openMenu(e, [
              {
                label: "Nova request",
                action: () => void createRequest(workspaceId, null),
              },
              {
                label: "Nova pasta",
                action: () => void createFolder(workspaceId, null),
              },
            ]);
          }}
          className="shrink-0 rounded p-1 text-muted hover:bg-surface-2 hover:text-fg"
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
            <path
              d="M8 3v10M3 8h10"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>

      {workspaceId ? (
        <SidebarTree workspaceId={workspaceId} filter={filter} />
      ) : (
        <div className="flex-1" />
      )}
    </div>
  );
}
