import { create } from "zustand";
import { persist } from "zustand/middleware";

interface UiState {
  activeWorkspaceId: string | null;
  selectedRequestId: string | null;
  editingNodeId: string | null;
  sending: Record<string, boolean>;
  sendError: Record<string, string | null>;
  activeEnvByWorkspace: Record<string, string | null>;
  envModalOpen: boolean;
  quickOpen: boolean;
  codeGenRequestId: string | null;
  cookieMgrOpen: boolean;
  uiZoom: number;
  contentFontSize: number;
  setActiveWorkspace: (id: string | null) => void;
  setSelectedRequest: (id: string | null) => void;
  setEditingNode: (id: string | null) => void;
  setSending: (id: string, v: boolean) => void;
  setSendError: (id: string, msg: string | null) => void;
  setActiveEnv: (workspaceId: string, envId: string | null) => void;
  setEnvModalOpen: (v: boolean) => void;
  setQuickOpen: (v: boolean) => void;
  setCodeGenRequest: (id: string | null) => void;
  setCookieMgrOpen: (v: boolean) => void;
  setUiZoom: (v: number) => void;
  setContentFontSize: (v: number) => void;
}

export const UI_ZOOM_MIN = 0.8;
export const UI_ZOOM_MAX = 1.4;
export const CONTENT_FS_MIN = 10;
export const CONTENT_FS_MAX = 22;

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      activeWorkspaceId: null,
      selectedRequestId: null,
      editingNodeId: null,
      sending: {},
      sendError: {},
      activeEnvByWorkspace: {},
      envModalOpen: false,
      quickOpen: false,
      codeGenRequestId: null,
      cookieMgrOpen: false,
      uiZoom: 1,
      contentFontSize: 12,
      setActiveWorkspace: (id) =>
        set({ activeWorkspaceId: id, selectedRequestId: null }),
      setSelectedRequest: (id) => set({ selectedRequestId: id }),
      setEditingNode: (id) => set({ editingNodeId: id }),
      setSending: (id, v) =>
        set((s) => ({ sending: { ...s.sending, [id]: v } })),
      setSendError: (id, msg) =>
        set((s) => ({ sendError: { ...s.sendError, [id]: msg } })),
      setActiveEnv: (workspaceId, envId) =>
        set((s) => ({
          activeEnvByWorkspace: {
            ...s.activeEnvByWorkspace,
            [workspaceId]: envId,
          },
        })),
      setEnvModalOpen: (v) => set({ envModalOpen: v }),
      setQuickOpen: (v) => set({ quickOpen: v }),
      setCodeGenRequest: (id) => set({ codeGenRequestId: id }),
      setCookieMgrOpen: (v) => set({ cookieMgrOpen: v }),
      setUiZoom: (v) =>
        set({ uiZoom: clamp(Math.round(v * 100) / 100, UI_ZOOM_MIN, UI_ZOOM_MAX) }),
      setContentFontSize: (v) =>
        set({ contentFontSize: clamp(Math.round(v), CONTENT_FS_MIN, CONTENT_FS_MAX) }),
    }),
    {
      name: "zinsono.ui",
      partialize: (s) => ({
        activeWorkspaceId: s.activeWorkspaceId,
        selectedRequestId: s.selectedRequestId,
        activeEnvByWorkspace: s.activeEnvByWorkspace,
        uiZoom: s.uiZoom,
        contentFontSize: s.contentFontSize,
      }),
    },
  ),
);
