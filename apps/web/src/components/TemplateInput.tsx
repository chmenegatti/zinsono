import { useEffect, useRef } from "react";
import { EditorState, RangeSetBuilder } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  keymap,
  type DecorationSet,
  type ViewUpdate,
} from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { completionKeymap, acceptCompletion } from "@codemirror/autocomplete";
import { findTokens, type ResponseTag, type VarMap } from "@/lib/template";
import { varAutocomplete } from "@/lib/varComplete";

export interface PillClick {
  from: number;
  to: number;
  kind: "var" | "response" | "invalid";
  name?: string;
  tag?: ResponseTag;
}

/** Contexto pra habilitar pills num campo (URL, header, param, form). */
export interface TemplateCtx {
  vars: VarMap;
  tagLabel: (tag: ResponseTag) => string;
  openVar: (name: string) => void;
  openTag: (tag: ResponseTag | null, replace: (encoded: string) => void) => void;
}

interface Handlers {
  vars: VarMap;
  tagLabel: (tag: ResponseTag) => string;
  onPill: (p: PillClick) => void;
}

class PillWidget extends WidgetType {
  constructor(
    readonly label: string,
    readonly resolved: boolean,
    readonly kind: "var" | "response" | "invalid",
    readonly from: number,
    readonly to: number,
    readonly h: Handlers,
    readonly name?: string,
    readonly tag?: ResponseTag,
  ) {
    super();
  }
  eq(o: PillWidget) {
    return (
      o.label === this.label &&
      o.resolved === this.resolved &&
      o.kind === this.kind &&
      o.from === this.from
    );
  }
  toDOM() {
    const span = document.createElement("span");
    span.className = `zin-pill zin-pill-${
      this.kind === "response" ? "res" : this.resolved ? "ok" : "bad"
    }`;
    if (this.kind === "response") {
      const arrow = document.createElement("span");
      arrow.textContent = "↳ ";
      arrow.style.opacity = "0.7";
      span.appendChild(arrow);
    }
    span.appendChild(document.createTextNode(this.label));
    span.title =
      this.kind === "var"
        ? this.resolved
          ? this.h.vars[this.name!]
          : "variável não definida"
        : "response tag";
    span.onmousedown = (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.h.onPill({
        from: this.from,
        to: this.to,
        kind: this.kind,
        name: this.name,
        tag: this.tag,
      });
    };
    return span;
  }
  ignoreEvent() {
    return false;
  }
}

const makePillTheme = (compact: boolean) =>
  EditorView.theme({
    "&": {
      fontSize: "12px",
      backgroundColor: "transparent",
      color: "var(--fg)",
    },
    ".cm-content": {
      fontFamily: "var(--font-mono)",
      padding: compact ? "5px 2px" : "9px 8px",
      caretColor: "var(--fg)",
    },
    ".cm-line": { padding: "0" },
    "&.cm-focused": { outline: "none" },
    ".cm-scroller": { overflow: "hidden" },
  ".zin-pill": {
    display: "inline-block",
    padding: "0 5px",
    margin: "0 1px",
    borderRadius: "4px",
    fontSize: "11px",
    fontWeight: "600",
    cursor: "pointer",
    verticalAlign: "baseline",
    lineHeight: "1.5",
  },
  ".zin-pill-ok": {
    background: "color-mix(in srgb, var(--accent) 25%, transparent)",
    color: "var(--accent)",
  },
  ".zin-pill-res": {
    background: "color-mix(in srgb, var(--info) 25%, transparent)",
    color: "var(--info)",
  },
  ".zin-pill-bad": {
    background: "color-mix(in srgb, var(--danger) 20%, transparent)",
    color: "var(--danger)",
  },
  ".cm-tooltip.cm-tooltip-autocomplete": {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: "6px",
    boxShadow: "0 8px 24px rgba(0,0,0,.35)",
  },
  ".cm-tooltip-autocomplete > ul": {
    fontFamily: "var(--font-mono)",
    maxHeight: "16em",
  },
  ".cm-tooltip-autocomplete > ul > li": {
    padding: "2px 6px",
    color: "var(--fg)",
  },
  ".cm-tooltip-autocomplete > ul > li[aria-selected]": {
    background: "color-mix(in srgb, var(--accent) 30%, transparent)",
    color: "var(--fg)",
  },
  ".cm-completionLabel": { color: "var(--accent)" },
  ".cm-completionMatchedText": {
    textDecoration: "none",
    color: "var(--accent)",
    fontWeight: "700",
  },
  ".cm-completionDetail": {
    color: "var(--muted)",
    fontStyle: "normal",
    marginLeft: "1em",
    float: "right",
  },
});

function pillPlugin(getH: () => Handlers) {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = this.build(view);
      }
      update(u: ViewUpdate) {
        this.decorations = this.build(u.view);
      }
      build(view: EditorView): DecorationSet {
        const h = getH();
        const builder = new RangeSetBuilder<Decoration>();
        const text = view.state.doc.toString();
        for (const tok of findTokens(text, h.vars)) {
          const label =
            tok.kind === "response" && tok.tag
              ? h.tagLabel(tok.tag)
              : (tok.name ?? tok.inner);
          builder.add(
            tok.from,
            tok.to,
            Decoration.replace({
              widget: new PillWidget(
                label,
                tok.resolved,
                tok.kind,
                tok.from,
                tok.to,
                h,
                tok.name,
                tok.tag,
              ),
            }),
          );
        }
        return builder.finish();
      }
    },
    {
      decorations: (v) => v.decorations,
      provide: (plugin) =>
        EditorView.atomicRanges.of(
          (view) => view.plugin(plugin)?.decorations ?? Decoration.none,
        ),
    },
  );
}

// Bloqueia quebra de linha (campo de linha única)
const singleLine = EditorState.transactionFilter.of((tr) =>
  tr.newDoc.lines > 1 ? [] : tr,
);

interface Props {
  value: string;
  onChange: (v: string) => void;
  onSubmit?: () => void;
  vars: VarMap;
  tagLabel: (tag: ResponseTag) => string;
  onPill: (p: PillClick) => void;
  /** Insere uma response tag: recebe uma função que grava o encoded no range digitado. */
  onInsertTag?: (apply: (encoded: string) => void) => void;
  compact?: boolean;
  placeholder?: string;
}

export function TemplateInput({
  value,
  onChange,
  onSubmit,
  vars,
  tagLabel,
  onPill,
  onInsertTag,
  compact = false,
  placeholder,
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const hRef = useRef<Handlers>({ vars, tagLabel, onPill });
  hRef.current = { vars, tagLabel, onPill };
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onSubmitRef = useRef(onSubmit);
  onSubmitRef.current = onSubmit;
  const onInsertTagRef = useRef(onInsertTag);
  onInsertTagRef.current = onInsertTag;

  useEffect(() => {
    if (!host.current) return;
    const state = EditorState.create({
      doc: value,
      extensions: [
        history(),
        singleLine,
        pillPlugin(() => hRef.current),
        varAutocomplete(
          () => hRef.current.vars,
          onInsertTagRef.current
            ? (v, from, to) =>
                onInsertTagRef.current?.((encoded) =>
                  v.dispatch({ changes: { from, to, insert: encoded } }),
                )
            : undefined,
        ),
        makePillTheme(compact),
        keymap.of([
          // completion primeiro: Esc/setas tratam o popup quando aberto
          ...completionKeymap.filter((k) => k.key !== "Enter"),
          {
            key: "Enter",
            run: (v) => {
              // popup aberto: Enter aceita a sugestão; senão, envia
              if (acceptCompletion(v)) return true;
              onSubmitRef.current?.();
              return true;
            },
          },
          ...defaultKeymap.filter((k) => k.key !== "Enter"),
          ...historyKeymap,
        ]),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) onChangeRef.current(u.state.doc.toString());
        }),
      ],
    });
    const v = new EditorView({ state, parent: host.current });
    view.current = v;
    return () => {
      v.destroy();
      view.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sincroniza valor externo (troca de request / edição de tag)
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    if (value !== v.state.doc.toString()) {
      v.dispatch({ changes: { from: 0, to: v.state.doc.length, insert: value } });
    }
  }, [value]);

  // Recolore pills quando as vars mudam (troca de environment)
  useEffect(() => {
    view.current?.dispatch({});
  }, [vars]);

  return (
    <div
      ref={host}
      className="min-w-0 flex-1 overflow-hidden"
      data-placeholder={placeholder}
    />
  );
}
