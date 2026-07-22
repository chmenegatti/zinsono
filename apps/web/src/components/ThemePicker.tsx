import { useState } from "react";
import { THEMES, useTheme } from "@/lib/theme";

export function ThemePicker() {
  const { theme, isDark, setTheme } = useTheme();
  const [open, setOpen] = useState(false);

  return (
    <div className="relative shrink-0">
      <button
        onClick={() => setOpen((v) => !v)}
        title="Tema"
        className="rounded p-1.5 text-muted hover:bg-surface-2 hover:text-fg"
      >
        {isDark ? (
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
            <path
              d="M13.5 9.5A6 6 0 116.5 2.5a5 5 0 007 7z"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
          </svg>
        ) : (
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
            <circle cx="8" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.3" />
            <path
              d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6L13 13M13 3l-1.4 1.4M4.4 11.6L3 13"
              stroke="currentColor"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
          </svg>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-9 z-50 w-56 rounded-md border border-border bg-surface p-2 shadow-xl">
            <div className="mb-1 px-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
              Tema
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTheme(t.id)}
                  className={`flex items-center gap-1.5 rounded border p-1.5 text-left text-[11px] transition-colors ${
                    theme === t.id
                      ? "border-accent bg-surface-2"
                      : "border-border hover:bg-surface-2"
                  }`}
                >
                  <span
                    className="flex size-6 shrink-0 items-center justify-center rounded"
                    style={{ background: t.swatch.bg }}
                  >
                    <span
                      className="size-3 rounded-full"
                      style={{ background: t.swatch.accent }}
                    />
                  </span>
                  <span className="truncate">{t.name}</span>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
