import { useEffect } from "react";
import {
  Group,
  Panel,
  Separator,
  useDefaultLayout,
} from "react-resizable-panels";
import { Sidebar } from "./components/Sidebar";
import { RequestPane } from "./components/RequestPane";
import { ResponsePane } from "./components/ResponsePane";
import { ContextMenuProvider } from "./components/ContextMenu";
import { EnvironmentModal } from "./components/EnvironmentModal";
import { QuickSwitcher } from "./components/QuickSwitcher";
import { CodeGenModal } from "./components/CodeGenModal";
import { CookieManager } from "./components/CookieManager";
import { createRequest, ensureSeed } from "./lib/actions";
import { sendRequest } from "./lib/send";
import { useUiStore } from "./lib/store";
import { db } from "./db";

function ResizeHandle() {
  return (
    <Separator className="w-[3px] shrink-0 bg-border transition-colors hover:bg-accent active:bg-accent" />
  );
}

export default function App() {
  const { defaultLayout, onLayoutChanged } = useDefaultLayout({
    id: "zinsono:layout",
    panelIds: ["sidebar", "request", "response"],
    storage: localStorage,
  });

  const uiZoom = useUiStore((s) => s.uiZoom);
  const contentFontSize = useUiStore((s) => s.contentFontSize);

  // Aplica zoom da interface e tamanho da fonte de conteúdo (body/resposta)
  useEffect(() => {
    document.documentElement.style.setProperty("zoom", String(uiZoom));
    document.documentElement.style.setProperty(
      "--fs-content",
      `${contentFontSize}px`,
    );
  }, [uiZoom, contentFontSize]);

  useEffect(() => {
    void ensureSeed();
    // Ctrl+N é reservado pelo browser; usamos Ctrl+Alt+N
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.altKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        const ws = useUiStore.getState().activeWorkspaceId;
        if (ws) void createRequest(ws, null);
      } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        const sel = useUiStore.getState().selectedRequestId;
        if (sel)
          void db.requests.get(sel).then((r) => r && sendRequest(r));
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "e") {
        e.preventDefault();
        useUiStore.getState().setEnvModalOpen(true);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") {
        e.preventDefault();
        useUiStore.getState().setQuickOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <ContextMenuProvider>
      <div className="h-full w-full bg-bg font-sans text-[13px] text-fg">
        <Group
          orientation="horizontal"
          defaultLayout={defaultLayout}
          onLayoutChanged={onLayoutChanged}
          className="h-full"
        >
          <Panel id="sidebar" defaultSize="20" minSize="12" maxSize="40">
            <Sidebar />
          </Panel>
          <ResizeHandle />
          <Panel id="request" defaultSize="40" minSize="25">
            <RequestPane />
          </Panel>
          <ResizeHandle />
          <Panel id="response" defaultSize="40" minSize="25">
            <ResponsePane />
          </Panel>
        </Group>
        <EnvironmentModal />
        <QuickSwitcher />
        <CodeGenModal />
        <CookieManager />
      </div>
    </ContextMenuProvider>
  );
}
