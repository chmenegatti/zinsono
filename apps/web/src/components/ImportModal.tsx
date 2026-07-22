import { useEffect, useRef, useState } from "react";
import { useUiStore } from "@/lib/store";
import { createRequest } from "@/lib/actions";
import { db } from "@/db";
import { importFile as importFromFile } from "@/lib/importFile";
import { parseCurl } from "@/lib/curl";

export function ImportModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const workspaceId = useUiStore((s) => s.activeWorkspaceId);
  const setSelected = useUiStore((s) => s.setSelectedRequest);
  const [curl, setCurl] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setCurl("");
      setMsg(null);
    }
  }, [open]);

  if (!open) return null;

  const importFile = async (file: File) => {
    try {
      const text = await file.text();
      const { workspaceId: wsId, format } = await importFromFile(text, file.name);
      const ws = await db.workspaces.get(wsId);
      useUiStore.getState().setActiveWorkspace(wsId);
      setMsg(`${format} importado como "${ws?.name}".`);
      setTimeout(onClose, 900);
    } catch (e) {
      setMsg(`Falha: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const importCurl = async () => {
    if (!workspaceId || !curl.trim()) return;
    try {
      const parsed = parseCurl(curl);
      let name = "cURL importado";
      try {
        if (parsed.url) name = new URL(parsed.url).pathname || name;
      } catch {
        /* url com template ou relativa: mantém nome padrão */
      }
      const id = await createRequest(workspaceId, null);
      await db.requests.update(id, {
        method: parsed.method,
        url: parsed.url,
        headers: parsed.headers,
        body: parsed.body,
        auth: parsed.auth,
        name,
        updatedAt: Date.now(),
      });
      setSelected(id);
      setMsg("Request criada a partir do cURL.");
      setTimeout(onClose, 700);
    } catch (e) {
      setMsg(`Falha: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50"
      onClick={onClose}
    >
      <div
        className="flex w-[min(620px,90vw)] flex-col gap-4 rounded-lg border border-border bg-surface p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-semibold">Importar</span>
          <button
            onClick={onClose}
            className="rounded p-1 text-muted hover:bg-surface-2 hover:text-fg"
          >
            ✕
          </button>
        </div>

        {/* Arquivo: Insomnia v4/v5 (JSON/YAML) ou HAR */}
        <div>
          <div className="mb-1 text-[12px] font-medium">
            Arquivo — Insomnia v4/v5 (JSON/YAML) ou HAR
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".json,.yaml,.yml,.har,application/json,application/yaml,text/yaml"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importFile(f);
              e.target.value = "";
            }}
            className="hidden"
          />
          <button
            onClick={() => fileRef.current?.click()}
            className="rounded bg-surface-2 px-3 py-1.5 text-[12px] hover:bg-accent hover:text-accent-fg"
          >
            Escolher arquivo…
          </button>
          <span className="ml-2 text-[11px] text-muted">
            Detecta o formato e cria um novo workspace.
          </span>
        </div>

        {/* cURL */}
        <div>
          <div className="mb-1 text-[12px] font-medium">Comando cURL</div>
          <textarea
            value={curl}
            onChange={(e) => setCurl(e.target.value)}
            placeholder="curl https://api.exemplo.com -H 'Authorization: Bearer ...'"
            spellCheck={false}
            rows={5}
            className="w-full resize-none rounded bg-surface-2 p-2 font-mono text-[12px] outline-none focus:ring-1 focus:ring-accent"
          />
          <button
            onClick={() => void importCurl()}
            disabled={!curl.trim() || !workspaceId}
            className="mt-1 rounded bg-accent px-3 py-1.5 text-[12px] font-semibold text-accent-fg hover:opacity-90 disabled:opacity-50"
          >
            Importar cURL
          </button>
        </div>

        {msg && <div className="text-[12px] text-muted">{msg}</div>}
      </div>
    </div>
  );
}
