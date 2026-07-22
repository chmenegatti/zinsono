import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type RequestModel } from "@/db";
import { METHOD_ABBR, METHOD_COLORS } from "@/lib/methods";
import { useUiStore } from "@/lib/store";

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");

/** Match fuzzy simples: caracteres do query em ordem, ignorando acentos. */
function fuzzy(query: string, text: string): boolean {
  const q = norm(query);
  if (q.length === 0) return true;
  const t = norm(text);
  let i = 0;
  for (const ch of t) {
    if (ch === q[i]) i++;
    if (i === q.length) return true;
  }
  return false;
}

export function QuickSwitcher() {
  const open = useUiStore((s) => s.quickOpen);
  const setOpen = useUiStore((s) => s.setQuickOpen);
  const workspaceId = useUiStore((s) => s.activeWorkspaceId);
  const setSelected = useUiStore((s) => s.setSelectedRequest);
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);

  const requests =
    useLiveQuery(
      () =>
        workspaceId
          ? db.requests.where("workspaceId").equals(workspaceId).toArray()
          : Promise.resolve<RequestModel[]>([]),
      [workspaceId],
    ) ?? [];

  const matches = useMemo(() => {
    const list = requests
      .filter((r) => fuzzy(q, `${r.method} ${r.name} ${r.url}`))
      .slice(0, 50);
    if (!q) return list.sort((a, b) => b.updatedAt - a.updatedAt);
    return list;
  }, [requests, q]);

  useEffect(() => {
    if (open) {
      setQ("");
      setIdx(0);
    }
  }, [open]);
  useEffect(() => setIdx(0), [q]);

  if (!open) return null;

  const choose = (id: string) => {
    setSelected(id);
    setOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center bg-black/40 pt-[15vh]"
      onClick={() => setOpen(false)}
    >
      <div
        className="w-[min(560px,90vw)] overflow-hidden rounded-lg border border-border bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setIdx((i) => Math.min(i + 1, matches.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setIdx((i) => Math.max(i - 1, 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (matches[idx]) choose(matches[idx].id);
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
          placeholder="Buscar request…"
          className="w-full border-b border-border bg-transparent px-4 py-3 text-[13px] outline-none placeholder:text-muted"
        />
        <div className="max-h-[50vh] overflow-y-auto py-1">
          {matches.length === 0 ? (
            <div className="px-4 py-6 text-center text-[12px] text-muted">
              Nenhuma request
            </div>
          ) : (
            matches.map((r, i) => (
              <button
                key={r.id}
                onClick={() => choose(r.id)}
                onMouseMove={() => setIdx(i)}
                className={`flex w-full items-center gap-2 px-4 py-1.5 text-left text-[12px] ${
                  i === idx ? "bg-surface-2" : ""
                }`}
              >
                <span
                  className="w-9 shrink-0 text-right font-mono text-[9px] font-bold"
                  style={{ color: METHOD_COLORS[r.method] }}
                >
                  {METHOD_ABBR[r.method]}
                </span>
                <span className="truncate">{r.name || "Sem nome"}</span>
                <span className="ml-auto truncate pl-2 text-[11px] text-muted">
                  {r.url}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
