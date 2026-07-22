import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";

export interface MenuItem {
  label: string;
  danger?: boolean;
  action: () => void;
}

type OpenMenu = (e: MouseEvent, items: MenuItem[]) => void;

const Ctx = createContext<OpenMenu>(() => {});

export const useContextMenu = () => useContext(Ctx);

export function ContextMenuProvider({ children }: { children: ReactNode }) {
  const [menu, setMenu] = useState<{
    x: number;
    y: number;
    items: MenuItem[];
  } | null>(null);

  const open = useCallback<OpenMenu>((e, items) => {
    e.preventDefault();
    e.stopPropagation();
    setMenu({ x: e.clientX, y: e.clientY, items });
  }, []);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("mousedown", close);
    window.addEventListener("blur", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", close);
      window.removeEventListener("blur", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  return (
    <Ctx.Provider value={open}>
      {children}
      {menu && (
        <div
          className="fixed z-50 min-w-44 rounded-md border border-border bg-surface py-1 shadow-xl"
          style={{
            left: Math.min(menu.x, window.innerWidth - 190),
            top: Math.min(menu.y, window.innerHeight - menu.items.length * 30 - 10),
          }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          {menu.items.map((it) => (
            <button
              key={it.label}
              onClick={() => {
                setMenu(null);
                it.action();
              }}
              className={`block w-full px-3 py-1.5 text-left text-[12px] hover:bg-surface-2 ${
                it.danger ? "text-danger" : "text-fg"
              }`}
            >
              {it.label}
            </button>
          ))}
        </div>
      )}
    </Ctx.Provider>
  );
}
