import {
  autocompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from "@codemirror/autocomplete";
import type { Extension } from "@codemirror/state";
import type { VarMap } from "./template";

const short = (v: string) => (v.length > 40 ? v.slice(0, 40) + "…" : v);

/**
 * Fonte de autocomplete de variáveis do environment (atual + base/global).
 * Sugere ao digitar — mesmo sem `{{ }}`; ao aceitar, insere `{{ nome }}`.
 * Dentro de `{{ }}` já aberto, completa só o nome e fecha se preciso.
 */
function source(getVars: () => VarMap) {
  return (ctx: CompletionContext): CompletionResult | null => {
    const vars = getVars();
    const names = Object.keys(vars);
    if (names.length === 0) return null;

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
    return { from, options, validFor: /^[\w.$-]*$/ };
  };
}

/** Extensão de autocomplete de variáveis (override — só nossas sugestões). */
export function varAutocomplete(getVars: () => VarMap): Extension {
  return autocompletion({
    override: [source(getVars)],
    activateOnTyping: true,
    icons: false,
  });
}
