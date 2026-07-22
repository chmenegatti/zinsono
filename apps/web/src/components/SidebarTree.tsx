import { useMemo, useState, type DragEvent, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type RequestModel } from "@/db";
import { METHOD_ABBR, METHOD_COLORS } from "@/lib/methods";
import { useUiStore } from "@/lib/store";
import {
  bulkDeleteRequests,
  bulkMoveRequests,
  createFolder,
  createRequest,
  deleteFolder,
  deleteRequest,
  duplicateRequest,
  moveFolder,
  moveRequest,
  renameFolder,
  renameRequest,
  toggleFolderCollapsed,
} from "@/lib/actions";
import { useContextMenu, type MenuItem } from "./ContextMenu";

const DND_TYPE = "application/x-zinsono-node";

interface DragPayload {
  kind: "folder" | "request";
  id: string;
}

type Node = {
  kind: "folder" | "request";
  id: string;
  name: string;
  sortKey: number;
  collapsed?: boolean;
  request?: RequestModel;
};

type DropPos = "before" | "after" | "inside";

function dropPosition(e: DragEvent, isFolder: boolean): DropPos {
  const rect = e.currentTarget.getBoundingClientRect();
  const y = e.clientY - rect.top;
  if (isFolder) {
    if (y < rect.height / 4) return "before";
    if (y > (rect.height * 3) / 4) return "after";
    return "inside";
  }
  return y < rect.height / 2 ? "before" : "after";
}

function keyBetween(siblings: Node[], targetIdx: number, pos: "before" | "after") {
  const target = siblings[targetIdx];
  if (pos === "before") {
    const prev = siblings[targetIdx - 1];
    return prev ? (prev.sortKey + target.sortKey) / 2 : target.sortKey - 1000;
  }
  const next = siblings[targetIdx + 1];
  return next ? (target.sortKey + next.sortKey) / 2 : target.sortKey + 1000;
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 16 16"
      fill="none"
      className={`shrink-0 transition-transform ${open ? "rotate-90" : ""}`}
    >
      <path
        d="M6 4l4 4-4 4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function NameEditor({
  initial,
  onCommit,
  onCancel,
}: {
  initial: string;
  onCommit: (v: string) => void;
  onCancel: () => void;
}) {
  const [v, setV] = useState(initial);
  const commit = () => {
    const t = v.trim();
    if (t && t !== initial) onCommit(t);
    else onCancel();
  };
  return (
    <input
      autoFocus
      value={v}
      onChange={(e) => setV(e.target.value)}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        else if (e.key === "Escape") onCancel();
        e.stopPropagation();
      }}
      onClick={(e) => e.stopPropagation()}
      className="w-full min-w-0 rounded bg-surface-2 px-1 text-[12px] outline-none ring-1 ring-accent"
    />
  );
}

export function SidebarTree({
  workspaceId,
  filter,
}: {
  workspaceId: string;
  filter: string;
}) {
  const folders = useLiveQuery(
    () => db.folders.where("workspaceId").equals(workspaceId).toArray(),
    [workspaceId],
  );
  const requests = useLiveQuery(
    () => db.requests.where("workspaceId").equals(workspaceId).toArray(),
    [workspaceId],
  );
  const selectedId = useUiStore((s) => s.selectedRequestId);
  const editingId = useUiStore((s) => s.editingNodeId);
  const setSelected = useUiStore((s) => s.setSelectedRequest);
  const setEditing = useUiStore((s) => s.setEditingNode);
  const openMenu = useContextMenu();
  const [indicator, setIndicator] = useState<{ id: string; pos: DropPos } | null>(
    null,
  );
  // Multi-seleção de requests (Ctrl/Cmd/Shift+click). Vazio = seleção única normal.
  const [multi, setMulti] = useState<Set<string>>(new Set());
  const [anchor, setAnchor] = useState<string | null>(null);

  const childrenOf = useMemo(() => {
    const map = new Map<string | null, Node[]>();
    const push = (key: string | null, node: Node) => {
      const arr = map.get(key) ?? [];
      arr.push(node);
      map.set(key, arr);
    };
    for (const f of folders ?? [])
      push(f.parentId, {
        kind: "folder",
        id: f.id,
        name: f.name,
        sortKey: f.sortKey,
        collapsed: f.collapsed,
      });
    for (const r of requests ?? [])
      push(r.folderId, {
        kind: "request",
        id: r.id,
        name: r.name,
        sortKey: r.sortKey,
        request: r,
      });
    for (const arr of map.values()) arr.sort((a, b) => a.sortKey - b.sortKey);
    return map;
  }, [folders, requests]);

  // Ordem visual achatada dos ids de request (para seleção por range com Shift)
  const flatRequestIds = useMemo(() => {
    const out: string[] = [];
    const walk = (key: string | null) => {
      for (const n of childrenOf.get(key) ?? []) {
        if (n.kind === "request") out.push(n.id);
        else if (!n.collapsed) walk(n.id);
      }
    };
    walk(null);
    return out;
  }, [childrenOf]);

  const folderList = useMemo(
    () =>
      (folders ?? [])
        .slice()
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((f) => ({ id: f.id, name: f.name })),
    [folders],
  );

  const handleRequestClick = (id: string, e: {
    metaKey: boolean;
    ctrlKey: boolean;
    shiftKey: boolean;
  }) => {
    if (e.metaKey || e.ctrlKey) {
      setMulti((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      setAnchor(id);
      setSelected(id);
    } else if (e.shiftKey && anchor) {
      const a = flatRequestIds.indexOf(anchor);
      const b = flatRequestIds.indexOf(id);
      if (a >= 0 && b >= 0) {
        const [lo, hi] = a < b ? [a, b] : [b, a];
        setMulti(new Set(flatRequestIds.slice(lo, hi + 1)));
      }
      setSelected(id);
    } else {
      setMulti(new Set());
      setAnchor(id);
      setSelected(id);
    }
  };

  const requestMenu = (id: string): MenuItem[] => {
    // Menu em lote quando há multi-seleção contendo o item clicado
    if (multi.size > 1 && multi.has(id)) {
      const ids = flatRequestIds.filter((x) => multi.has(x));
      const moveItems: MenuItem[] = [
        {
          label: "Mover para a raiz",
          action: () => {
            void bulkMoveRequests(ids, null);
            setMulti(new Set());
          },
        },
        ...folderList.map((f) => ({
          label: `Mover para: ${f.name}`,
          action: () => {
            void bulkMoveRequests(ids, f.id);
            setMulti(new Set());
          },
        })),
      ];
      return [
        ...moveItems,
        {
          label: `Excluir ${ids.length} selecionadas`,
          danger: true,
          action: () => {
            void bulkDeleteRequests(ids);
            setMulti(new Set());
          },
        },
      ];
    }
    return [
      { label: "Renomear", action: () => setEditing(id) },
      { label: "Duplicar", action: () => void duplicateRequest(id) },
      {
        label: "Gerar código",
        action: () => useUiStore.getState().setCodeGenRequest(id),
      },
      {
        label: "Excluir",
        danger: true,
        action: () => void deleteRequest(id),
      },
    ];
  };

  const indicatorClass = (id: string) => {
    if (indicator?.id !== id) return "";
    if (indicator.pos === "before")
      return " shadow-[inset_0_2px_0_0_var(--accent)]";
    if (indicator.pos === "after")
      return " shadow-[inset_0_-2px_0_0_var(--accent)]";
    return " bg-accent/20";
  };

  const handleDrop = (
    e: DragEvent,
    node: Node,
    parentKey: string | null,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setIndicator(null);
    const raw = e.dataTransfer.getData(DND_TYPE);
    if (!raw) return;
    const payload = JSON.parse(raw) as DragPayload;
    if (payload.id === node.id) return;

    const pos = dropPosition(e, node.kind === "folder");
    let destParent: string | null;
    let key: number;
    if (pos === "inside" && node.kind === "folder") {
      destParent = node.id;
      const kids = childrenOf.get(node.id) ?? [];
      key = kids.length ? kids[kids.length - 1].sortKey + 1000 : 1000;
    } else {
      destParent = parentKey;
      const siblings = childrenOf.get(parentKey) ?? [];
      const idx = siblings.findIndex((s) => s.id === node.id);
      key = keyBetween(siblings, idx, pos === "inside" ? "after" : pos);
    }
    if (payload.kind === "request") void moveRequest(payload.id, destParent, key);
    else void moveFolder(payload.id, destParent, key);
  };

  const dndProps = (node: Node, parentKey: string | null) => ({
    draggable: editingId !== node.id,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.setData(
        DND_TYPE,
        JSON.stringify({ kind: node.kind, id: node.id }),
      );
      e.dataTransfer.effectAllowed = "move";
    },
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes(DND_TYPE)) return;
      e.preventDefault();
      e.stopPropagation();
      setIndicator({ id: node.id, pos: dropPosition(e, node.kind === "folder") });
    },
    onDragLeave: () =>
      setIndicator((cur) => (cur?.id === node.id ? null : cur)),
    onDrop: (e: DragEvent) => handleDrop(e, node, parentKey),
  });

  function renderNodes(parentKey: string | null, depth: number): ReactNode {
    const nodes = childrenOf.get(parentKey) ?? [];
    return nodes.map((node) => {
      const pad = { paddingLeft: 8 + depth * 14 };
      const editing = editingId === node.id;

      if (node.kind === "folder") {
        return (
          <div key={node.id}>
            <div
              {...dndProps(node, parentKey)}
              onClick={() => void toggleFolderCollapsed(node.id)}
              onDoubleClick={() => setEditing(node.id)}
              onContextMenu={(e) =>
                openMenu(e, [
                  {
                    label: "Nova request",
                    action: () => void createRequest(workspaceId, node.id),
                  },
                  {
                    label: "Nova pasta",
                    action: () => void createFolder(workspaceId, node.id),
                  },
                  { label: "Renomear", action: () => setEditing(node.id) },
                  {
                    label: "Excluir",
                    danger: true,
                    action: () => void deleteFolder(node.id),
                  },
                ])
              }
              style={pad}
              className={`flex cursor-default items-center gap-1.5 py-1 pr-2 text-[12px] text-fg hover:bg-surface-2/50${indicatorClass(node.id)}`}
            >
              <Chevron open={!node.collapsed} />
              {editing ? (
                <NameEditor
                  initial={node.name}
                  onCommit={(v) => {
                    void renameFolder(node.id, v);
                    setEditing(null);
                  }}
                  onCancel={() => setEditing(null)}
                />
              ) : (
                <span className="truncate font-medium">{node.name}</span>
              )}
            </div>
            {!node.collapsed && renderNodes(node.id, depth + 1)}
          </div>
        );
      }

      const r = node.request!;
      const inMulti = multi.has(node.id);
      const selected = selectedId === node.id || inMulti;
      return (
        <div
          key={node.id}
          {...dndProps(node, parentKey)}
          onClick={(e) => handleRequestClick(node.id, e)}
          onDoubleClick={() => setEditing(node.id)}
          onContextMenu={(e) => {
            if (!(multi.size > 1 && multi.has(node.id))) {
              // clique direito fora da multi-seleção reseta pra item único
              if (!multi.has(node.id)) setMulti(new Set());
            }
            openMenu(e, requestMenu(node.id));
          }}
          style={pad}
          className={`flex cursor-default items-center gap-1.5 py-1 pr-2 text-[12px]${
            inMulti
              ? " bg-accent/20"
              : selected
                ? " bg-surface-2"
                : " hover:bg-surface-2/50"
          }${indicatorClass(node.id)}`}
        >
          <span
            className="w-8 shrink-0 text-right font-mono text-[9px] font-bold"
            style={{ color: METHOD_COLORS[r.method] }}
          >
            {METHOD_ABBR[r.method]}
          </span>
          {editing ? (
            <NameEditor
              initial={node.name}
              onCommit={(v) => {
                void renameRequest(node.id, v);
                setEditing(null);
              }}
              onCancel={() => setEditing(null)}
            />
          ) : (
            <span className={`truncate ${selected ? "text-fg" : "text-fg/90"}`}>
              {node.name || "Sem nome"}
            </span>
          )}
        </div>
      );
    });
  }

  /* Modo filtro: lista achatada de requests que batem com o texto */
  const q = filter.trim().toLowerCase();
  if (q) {
    const matches = (requests ?? [])
      .filter(
        (r) =>
          r.name.toLowerCase().includes(q) || r.url.toLowerCase().includes(q),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
    return (
      <div className="flex-1 overflow-y-auto py-1">
        {matches.length === 0 && (
          <div className="p-4 text-center text-[12px] text-muted">
            Nada bate com &quot;{filter}&quot;
          </div>
        )}
        {matches.map((r) => (
          <div
            key={r.id}
            onClick={() => setSelected(r.id)}
            className={`flex cursor-default items-center gap-1.5 py-1 pl-2 pr-2 text-[12px]${
              selectedId === r.id ? " bg-surface-2" : " hover:bg-surface-2/50"
            }`}
          >
            <span
              className="w-8 shrink-0 text-right font-mono text-[9px] font-bold"
              style={{ color: METHOD_COLORS[r.method] }}
            >
              {METHOD_ABBR[r.method]}
            </span>
            <span className="truncate">{r.name || "Sem nome"}</span>
          </div>
        ))}
      </div>
    );
  }

  const rootNodes = childrenOf.get(null) ?? [];
  return (
    <div
      className="flex-1 overflow-y-auto py-1"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes(DND_TYPE)) e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIndicator(null);
        const raw = e.dataTransfer.getData(DND_TYPE);
        if (!raw) return;
        const payload = JSON.parse(raw) as DragPayload;
        const key = rootNodes.length
          ? rootNodes[rootNodes.length - 1].sortKey + 1000
          : 1000;
        if (payload.kind === "request") void moveRequest(payload.id, null, key);
        else void moveFolder(payload.id, null, key);
      }}
      onContextMenu={(e) =>
        openMenu(e, [
          {
            label: "Nova request",
            action: () => void createRequest(workspaceId, null),
          },
          {
            label: "Nova pasta",
            action: () => void createFolder(workspaceId, null),
          },
        ])
      }
    >
      {rootNodes.length === 0 ? (
        <div className="flex flex-col items-center gap-2 p-4 text-center">
          <span className="text-[12px] text-muted">Nenhuma request ainda</span>
          <button
            onClick={() => void createRequest(workspaceId, null)}
            className="rounded bg-surface-2 px-3 py-1 text-[12px] hover:bg-accent hover:text-accent-fg"
          >
            ＋ Nova request
          </button>
        </div>
      ) : (
        renderNodes(null, 0)
      )}
    </div>
  );
}
