import type { KeyValue } from "@zinsono/shared";
import { TemplateInput, type TemplateCtx } from "./TemplateInput";

const uid = () => crypto.randomUUID();

interface Props {
  items: KeyValue[];
  onChange: (items: KeyValue[]) => void;
  namePlaceholder?: string;
  valuePlaceholder?: string;
  template?: TemplateCtx;
}

/** Editor de pares chave/valor com linha-fantasma que materializa ao digitar. */
export function KeyValueEditor({
  items,
  onChange,
  namePlaceholder = "nome",
  valuePlaceholder = "valor",
  template,
}: Props) {
  const rows = [
    ...items,
    { id: "__ghost__", name: "", value: "", enabled: true } as KeyValue,
  ];

  const patch = (idx: number, part: Partial<KeyValue>) => {
    if (idx === items.length) {
      // materializa a linha-fantasma
      onChange([...items, { id: uid(), name: "", value: "", enabled: true, ...part }]);
    } else {
      const next = items.slice();
      next[idx] = { ...next[idx], ...part };
      onChange(next);
    }
  };

  const remove = (idx: number) => {
    onChange(items.filter((_, i) => i !== idx));
  };

  return (
    <div className="flex flex-col">
      {rows.map((row, idx) => {
        const ghost = idx === items.length;
        return (
          <div
            key={row.id}
            className={`group flex items-center gap-1 border-b border-border/50 px-2 ${
              row.enabled ? "" : "opacity-45"
            }`}
          >
            <input
              type="checkbox"
              checked={row.enabled}
              disabled={ghost}
              onChange={(e) => patch(idx, { enabled: e.target.checked })}
              className="size-3 shrink-0 accent-accent disabled:opacity-0"
            />
            <input
              value={row.name}
              onChange={(e) => patch(idx, { name: e.target.value })}
              placeholder={namePlaceholder}
              spellCheck={false}
              className="w-1/3 min-w-0 bg-transparent py-1.5 font-mono text-[12px] outline-none placeholder:text-muted/60"
            />
            {template ? (
              <TemplateInput
                value={row.value}
                onChange={(v) => patch(idx, { value: v })}
                vars={template.vars}
                tagLabel={template.tagLabel}
                onPill={(p) => {
                  const cur = row.value;
                  if (p.kind === "response") {
                    template.openTag(p.tag ?? null, (enc) =>
                      patch(idx, {
                        value: cur.slice(0, p.from) + enc + cur.slice(p.to),
                      }),
                    );
                  } else if (p.name) {
                    template.openVar(p.name);
                  }
                }}
                onInsertTag={(apply) => template.openTag(null, apply)}
                compact
                placeholder={valuePlaceholder}
              />
            ) : (
              <input
                value={row.value}
                onChange={(e) => patch(idx, { value: e.target.value })}
                placeholder={valuePlaceholder}
                spellCheck={false}
                className="flex-1 bg-transparent py-1.5 font-mono text-[12px] outline-none placeholder:text-muted/60"
              />
            )}
            <button
              onClick={() => remove(idx)}
              tabIndex={-1}
              className={`shrink-0 px-1 text-muted opacity-0 hover:text-danger group-hover:opacity-100 ${
                ghost ? "invisible" : ""
              }`}
              title="Remover"
            >
              ✕
            </button>
          </div>
        );
      })}
    </div>
  );
}
