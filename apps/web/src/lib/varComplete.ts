import {
  autocompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from "@codemirror/autocomplete";
import type { EditorView } from "@codemirror/view";
import type { Extension } from "@codemirror/state";
import type { VarMap } from "./template";

const short = (v: string) => (v.length > 40 ? v.slice(0, 40) + "…" : v);

/** Chamado ao aceitar a sugestão de auto-request — abre o editor de tag. */
export type RequestTagHandler = (
  view: EditorView,
  from: number,
  to: number,
) => void;

// Sugestão especial de auto-request (aparece ao digitar "request"/"response")
function requestTagOption(onRequestTag: RequestTagHandler): Completion {
  return {
    label: "response request auto-request",
    displayLabel: "↳ Auto-request",
    detail: "resposta de outra request",
    type: "keyword",
    boost: -50, // fica abaixo das variáveis quando ambas casam
    apply: (view, _c, from, to) => onRequestTag(view, from, to),
  };
}

/**
 * Fonte de autocomplete de variáveis do environment (atual + base/global).
 * Sugere ao digitar — mesmo sem `{{ }}`; ao aceitar, insere `{{ nome }}`.
 * Dentro de `{{ }}` já aberto, completa só o nome e fecha se preciso.
 * Também sugere a tag de auto-request (abre o editor ao aceitar).
 */
function source(getVars: () => VarMap, onRequestTag?: RequestTagHandler) {
  return (ctx: CompletionContext): CompletionResult | null => {
    const vars = getVars();
    const names = Object.keys(vars);

    // Caso 1: cursor dentro de {{ … }}
    const braces = ctx.matchBefore(/\{\{\s*[\w.$-]*$/);
    if (braces) {
      const partial = /[\w.$-]*$/.exec(braces.text)?.[0] ?? "";
      const from = ctx.pos - partial.length;
      const after = ctx.state.sliceDoc(ctx.pos, ctx.pos + 2);
      const closing = after.startsWith("}}") ? "" : " }}";
      const options: Completion[] = names.map((n) => ({
        label: n,
        type: "variable",
        detail: short(vars[n]),
        apply: n + closing,
      }));
      if (options.length === 0) return null;
      return { from, options, validFor: /^[\w.$-]*$/ };
    }

    // Caso 2: palavra solta sendo digitada (sem chaves)
    const word = ctx.matchBefore(/[\w.$-]+/);
    if (!word && !ctx.explicit) return null;
    const from = word ? word.from : ctx.pos;
    const options: Completion[] = names.map((n) => ({
      label: n,
      type: "variable",
      detail: short(vars[n]),
      apply: `{{ ${n} }}`,
    }));
    if (onRequestTag) options.push(requestTagOption(onRequestTag));
    if (options.length === 0) return null;
    return { from, options, validFor: /^[\w.$-]*$/ };
  };
}

/** Extensão de autocomplete de variáveis (override — só nossas sugestões). */
export function varAutocomplete(
  getVars: () => VarMap,
  onRequestTag?: RequestTagHandler,
): Extension {
  return autocompletion({
    override: [source(getVars, onRequestTag)],
    activateOnTyping: true,
    icons: false,
  });
}
