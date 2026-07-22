import { useEffect, useState } from "react";
import { db } from "@/db";
import { useUiStore } from "@/lib/store";
import { preparePayload, varMapFor } from "@/lib/prepare";
import { toCurl, toFetch } from "@/lib/codegen";

type Lang = "cURL" | "fetch";

export function CodeGenModal() {
  const reqId = useUiStore((s) => s.codeGenRequestId);
  const close = useUiStore((s) => s.setCodeGenRequest);
  const [lang, setLang] = useState<Lang>("cURL");
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!reqId) return;
    let alive = true;
    void (async () => {
      const r = await db.requests.get(reqId);
      if (!r || !alive) return;
      const vars = await varMapFor(r);
      const prepared = preparePayload(r, vars);
      if (!alive) return;
      setCode(lang === "cURL" ? toCurl(prepared) : toFetch(prepared));
    })();
    return () => {
      alive = false;
    };
  }, [reqId, lang]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close(null);
    };
    if (reqId) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [reqId, close]);

  if (!reqId) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50"
      onClick={() => close(null)}
    >
      <div
        className="flex h-[60vh] w-[min(680px,90vw)] flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-11 shrink-0 items-center justify-between border-b border-border px-4">
          <span className="text-[13px] font-semibold">Gerar código</span>
          <button
            onClick={() => close(null)}
            className="rounded p-1 text-muted hover:bg-surface-2 hover:text-fg"
          >
            ✕
          </button>
        </div>
        <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border px-2">
          {(["cURL", "fetch"] as Lang[]).map((l) => (
            <button
              key={l}
              onClick={() => setLang(l)}
              className={`rounded px-3 py-1 text-[12px] ${
                lang === l ? "bg-surface-2 text-fg" : "text-muted hover:text-fg"
              }`}
            >
              {l}
            </button>
          ))}
          <button
            onClick={() => {
              void navigator.clipboard.writeText(code);
              setCopied(true);
              setTimeout(() => setCopied(false), 1200);
            }}
            className="ml-auto rounded bg-accent px-3 py-1 text-[12px] font-semibold text-accent-fg hover:opacity-90"
          >
            {copied ? "Copiado!" : "Copiar"}
          </button>
        </div>
        <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-all bg-bg p-4 font-mono text-[12px] leading-relaxed">
          {code}
        </pre>
      </div>
    </div>
  );
}
