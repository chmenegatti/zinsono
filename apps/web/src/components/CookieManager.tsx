import { useEffect } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Cookie } from "@/db";
import { useUiStore } from "@/lib/store";
import { clearCookies, deleteCookie } from "@/lib/cookies";

function expiryLabel(c: Cookie): string {
  if (c.expires === null) return "Sessão";
  const d = new Date(c.expires);
  return d < new Date() ? "Expirado" : d.toLocaleString();
}

export function CookieManager() {
  const open = useUiStore((s) => s.cookieMgrOpen);
  const setOpen = useUiStore((s) => s.setCookieMgrOpen);
  const workspaceId = useUiStore((s) => s.activeWorkspaceId);

  const cookies =
    useLiveQuery(
      () =>
        workspaceId
          ? db.cookies.where("workspaceId").equals(workspaceId).toArray()
          : Promise.resolve<Cookie[]>([]),
      [workspaceId],
    ) ?? [];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    if (open) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  if (!open || !workspaceId) return null;

  const sorted = [...cookies].sort(
    (a, b) => a.domain.localeCompare(b.domain) || a.name.localeCompare(b.name),
  );

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50"
      onClick={() => setOpen(false)}
    >
      <div
        className="flex h-[65vh] w-[min(760px,92vw)] flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-11 shrink-0 items-center justify-between border-b border-border px-4">
          <span className="text-[13px] font-semibold">
            Cookie Jar
            <span className="ml-2 text-[11px] font-normal text-muted">
              {cookies.length} cookie{cookies.length === 1 ? "" : "s"}
            </span>
          </span>
          <div className="flex items-center gap-2">
            {cookies.length > 0 && (
              <button
                onClick={() => void clearCookies(workspaceId)}
                className="rounded px-2 py-1 text-[12px] text-danger hover:bg-danger/10"
              >
                Limpar tudo
              </button>
            )}
            <button
              onClick={() => setOpen(false)}
              className="rounded p-1 text-muted hover:bg-surface-2 hover:text-fg"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-auto">
          {sorted.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-1 text-muted">
              <span className="text-[12px]">Nenhum cookie ainda</span>
              <span className="text-[11px]">
                Respostas com Set-Cookie aparecem aqui e são reenviadas
                automaticamente.
              </span>
            </div>
          ) : (
            <table className="w-full text-[12px]">
              <thead className="sticky top-0 bg-surface">
                <tr className="border-b border-border text-left text-muted">
                  <th className="px-3 py-2 font-medium">Domínio</th>
                  <th className="px-2 py-2 font-medium">Nome</th>
                  <th className="px-2 py-2 font-medium">Valor</th>
                  <th className="px-2 py-2 font-medium">Path</th>
                  <th className="px-2 py-2 font-medium">Expira</th>
                  <th className="px-2 py-2 font-medium">Flags</th>
                  <th className="px-2 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((c) => (
                  <tr
                    key={c.id}
                    className="border-b border-border/50 align-top hover:bg-surface-2/40"
                  >
                    <td className="whitespace-nowrap px-3 py-1.5 font-mono">
                      {c.hostOnly ? c.domain : `.${c.domain}`}
                    </td>
                    <td className="px-2 py-1.5 font-mono text-accent">{c.name}</td>
                    <td className="max-w-40 truncate px-2 py-1.5 font-mono">
                      {c.value}
                    </td>
                    <td className="px-2 py-1.5 font-mono text-muted">{c.path}</td>
                    <td className="whitespace-nowrap px-2 py-1.5 text-muted">
                      {expiryLabel(c)}
                    </td>
                    <td className="px-2 py-1.5 text-[10px] text-muted">
                      {[c.secure && "Secure", c.httpOnly && "HttpOnly"]
                        .filter(Boolean)
                        .join(" · ")}
                    </td>
                    <td className="px-2 py-1.5">
                      <button
                        onClick={() => void deleteCookie(c.id)}
                        className="text-muted hover:text-danger"
                        title="Remover"
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
