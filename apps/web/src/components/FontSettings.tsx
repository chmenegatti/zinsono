import { useState } from "react";
import {
  CONTENT_FS_MAX,
  CONTENT_FS_MIN,
  UI_ZOOM_MAX,
  UI_ZOOM_MIN,
  useUiStore,
} from "@/lib/store";

function Stepper({
  label,
  value,
  display,
  onDec,
  onInc,
  onReset,
  canDec,
  canInc,
}: {
  label: string;
  value: number;
  display: string;
  onDec: () => void;
  onInc: () => void;
  onReset: () => void;
  canDec: boolean;
  canInc: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-1 py-1.5">
      <button
        onClick={onReset}
        title="Restaurar padrão"
        className="text-[12px] text-fg hover:text-accent"
      >
        {label}
      </button>
      <div className="flex items-center gap-1">
        <button
          onClick={onDec}
          disabled={!canDec}
          className="flex size-6 items-center justify-center rounded bg-surface-2 text-[13px] hover:bg-accent hover:text-accent-fg disabled:opacity-40"
        >
          A−
        </button>
        <span className="w-12 text-center font-mono text-[11px] text-muted">
          {display}
        </span>
        <button
          onClick={onInc}
          disabled={!canInc}
          className="flex size-6 items-center justify-center rounded bg-surface-2 text-[15px] hover:bg-accent hover:text-accent-fg disabled:opacity-40"
        >
          A+
        </button>
      </div>
      <span className="sr-only">{value}</span>
    </div>
  );
}

export function FontSettings() {
  const [open, setOpen] = useState(false);
  const uiZoom = useUiStore((s) => s.uiZoom);
  const contentFontSize = useUiStore((s) => s.contentFontSize);
  const setUiZoom = useUiStore((s) => s.setUiZoom);
  const setContentFontSize = useUiStore((s) => s.setContentFontSize);

  return (
    <div className="relative shrink-0">
      <button
        onClick={() => setOpen((v) => !v)}
        title="Aparência / fonte"
        className="rounded p-1.5 text-muted hover:bg-surface-2 hover:text-fg"
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
          <path
            d="M2 12l2.5-8 2.5 8M3 9.5h3.8M9 4h4M11 4v8"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-9 z-50 w-64 rounded-md border border-border bg-surface p-2 shadow-xl">
            <div className="mb-1 px-1 text-[11px] font-semibold uppercase tracking-wide text-muted">
              Tamanho da fonte
            </div>
            <Stepper
              label="Interface"
              value={uiZoom}
              display={`${Math.round(uiZoom * 100)}%`}
              onDec={() => setUiZoom(uiZoom - 0.1)}
              onInc={() => setUiZoom(uiZoom + 0.1)}
              onReset={() => setUiZoom(1)}
              canDec={uiZoom > UI_ZOOM_MIN + 1e-6}
              canInc={uiZoom < UI_ZOOM_MAX - 1e-6}
            />
            <Stepper
              label="Body e resposta"
              value={contentFontSize}
              display={`${contentFontSize}px`}
              onDec={() => setContentFontSize(contentFontSize - 1)}
              onInc={() => setContentFontSize(contentFontSize + 1)}
              onReset={() => setContentFontSize(12)}
              canDec={contentFontSize > CONTENT_FS_MIN}
              canInc={contentFontSize < CONTENT_FS_MAX}
            />
            <p className="px-1 pt-1 text-[10px] text-muted">
              Clique no rótulo pra restaurar o padrão.
            </p>
          </div>
        </>
      )}
    </div>
  );
}
