import { useEffect, useRef } from "react";
import { EditorState, Compartment, RangeSetBuilder } from "@codemirror/state";
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  Decoration,
  ViewPlugin,
  type DecorationSet,
  type ViewUpdate,
} from "@codemirror/view";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import {
  bracketMatching,
  foldGutter,
  syntaxHighlighting,
  HighlightStyle,
} from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import { completionKeymap } from "@codemirror/autocomplete";
import { json } from "@codemirror/lang-json";
import { html } from "@codemirror/lang-html";
import { findTokens, type VarMap } from "@/lib/template";
import { varAutocomplete } from "@/lib/varComplete";

// Cores derivadas dos tokens do tema (CSS vars) — segue o tema ativo.
const themedHighlight = HighlightStyle.define([
  { tag: [t.propertyName, t.attributeName], color: "var(--accent)" },
  { tag: [t.string, t.special(t.string)], color: "var(--success)" },
  { tag: [t.number, t.bool, t.null, t.atom], color: "var(--warning)" },
  { tag: [t.keyword, t.tagName], color: "var(--info)" },
  { tag: [t.comment], color: "var(--muted)", fontStyle: "italic" },
  { tag: [t.punctuation, t.separator, t.bracket], color: "var(--muted)" },
  { tag: [t.invalid], color: "var(--danger)" },
]);

export type EditorLang = "json" | "html" | "text";

const baseTheme = EditorView.theme({
  "&": {
    height: "100%",
    fontSize: "var(--fs-content, 12px)",
    backgroundColor: "transparent",
    color: "var(--fg)",
  },
  ".cm-content": {
    fontFamily: "var(--font-mono)",
    caretColor: "var(--fg)",
  },
  ".cm-scroller": { fontFamily: "var(--font-mono)", overflow: "auto" },
  "&.cm-focused": { outline: "none" },
  ".cm-gutters": {
    backgroundColor: "transparent",
    color: "var(--muted)",
    border: "none",
  },
  ".cm-activeLine": { backgroundColor: "color-mix(in srgb, var(--fg) 5%, transparent)" },
  ".cm-activeLineGutter": { backgroundColor: "transparent" },
  ".cm-cursor": { borderLeftColor: "var(--fg)" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": {
    backgroundColor: "color-mix(in srgb, var(--accent) 30%, transparent)",
  },
  ".tok-ok": { color: "var(--accent)", fontWeight: "600" },
  ".tok-bad": {
    color: "var(--danger)",
    textDecoration: "underline wavy",
    textDecorationThickness: "1px",
  },
  ".cm-tooltip.cm-tooltip-autocomplete": {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: "6px",
    boxShadow: "0 8px 24px rgba(0,0,0,.35)",
  },
  ".cm-tooltip-autocomplete > ul": { fontFamily: "var(--font-mono)" },
  ".cm-tooltip-autocomplete > ul > li": { padding: "2px 6px", color: "var(--fg)" },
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

function templatePlugin(getVars: () => VarMap) {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = this.build(view);
      }
      update(u: ViewUpdate) {
        if (u.docChanged || u.viewportChanged)
          this.decorations = this.build(u.view);
      }
      build(view: EditorView): DecorationSet {
        const vars = getVars();
        const builder = new RangeSetBuilder<Decoration>();
        for (const { from, to } of view.visibleRanges) {
          const text = view.state.doc.sliceString(from, to);
          for (const tok of findTokens(text, vars)) {
            builder.add(
              from + tok.from,
              from + tok.to,
              Decoration.mark({ class: tok.resolved ? "tok-ok" : "tok-bad" }),
            );
          }
        }
        return builder.finish();
      }
    },
    { decorations: (v) => v.decorations },
  );
}

function langExt(lang: EditorLang) {
  if (lang === "json") return json();
  if (lang === "html") return html();
  return [];
}

interface Props {
  value: string;
  onChange: (v: string) => void;
  language: EditorLang;
  vars: VarMap;
  readOnly?: boolean;
  placeholder?: string;
}

export function CodeEditor({
  value,
  onChange,
  language,
  vars,
  readOnly = false,
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const langComp = useRef(new Compartment());
  // ref sempre atual pras vars, lido pelo plugin sem recriar o editor
  const varsRef = useRef(vars);
  varsRef.current = vars;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (!host.current) return;
    const state = EditorState.create({
      doc: value,
      extensions: [
        lineNumbers(),
        foldGutter(),
        history(),
        bracketMatching(),
        highlightActiveLine(),
        syntaxHighlighting(themedHighlight, { fallback: true }),
        keymap.of([...completionKeymap, ...defaultKeymap, ...historyKeymap]),
        langComp.current.of(langExt(language)),
        templatePlugin(() => varsRef.current),
        ...(readOnly ? [] : [varAutocomplete(() => varsRef.current)]),
        baseTheme,
        EditorView.lineWrapping,
        EditorState.readOnly.of(readOnly),
        EditorView.editable.of(!readOnly),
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

  // Troca de linguagem
  useEffect(() => {
    view.current?.dispatch({
      effects: langComp.current.reconfigure(langExt(language)),
    });
  }, [language]);

  // Sincroniza valor externo (troca de request)
  useEffect(() => {
    const v = view.current;
    if (!v) return;
    if (value !== v.state.doc.toString()) {
      v.dispatch({
        changes: { from: 0, to: v.state.doc.length, insert: value },
      });
    }
  }, [value]);

  // Redecora quando as vars mudam (troca de environment)
  useEffect(() => {
    view.current?.dispatch({});
  }, [vars]);

  return <div ref={host} className="h-full overflow-hidden" />;
}
