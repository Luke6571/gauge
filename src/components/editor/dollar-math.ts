import { Extension } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { Fragment, type Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";

type Meta = { add: number };
/** Where each `$` that may start maths is: only ones just typed, so dollars already in a note (or written \$) stay text. */
const dollarKey = new PluginKey<number[]>("gauge-dollar-math");

/** A `$` inside maths is a dollar sign there too, so KaTeX needs it as \$. */
const asTex = (body: string) => body.replace(/(^|[^\\])\$/g, "$1\\$").trim();

/** Put `$` in at the cursor as it is; `starts` when it may begin some maths. */
function plain(state: EditorState, starts: boolean): Transaction {
  const { from, to } = state.selection;
  const tr = state.tr.insertText("$", from, to);
  return starts ? tr.setMeta(dollarKey, { add: from } satisfies Meta) : tr;
}

/** The words from `from` to the cursor become an equation block; what was around them stays above and below it. */
function display(state: EditorState, from: number, tex: string): Transaction {
  const { $from } = state.selection;
  const equation = state.schema.nodes.equation.create({ tex });
  const container = state.schema.nodes.blockContainer;
  const line = (content: Fragment) => container.create(null, state.schema.nodes.paragraph.create(null, content));
  const rest = $from.parent.content.cut($from.parentOffset);
  const tr = closeHistory(state.tr);
  const boxDepth = $from.depth - 1;
  const next = state.doc.resolve($from.after(boxDepth)).nodeAfter;
  const nextIsEmpty = next?.type === container && next.firstChild?.type.name === "paragraph" && next.content.size === next.firstChild.nodeSize && next.firstChild.content.size === 0;
  const after: PmNode[] = rest.size || !nextIsEmpty ? [line(rest)] : [];

  if (from === $from.start()) tr.replaceWith($from.before(), $from.after(), equation);
  else {
    tr.delete(from, $from.end());
    after.unshift(container.create(null, equation));
  }
  // Below the block (and anything nested under it).
  const below = tr.mapping.map($from.after(boxDepth));
  tr.insert(below, after);
  const line1 = below + (from === $from.start() ? 0 : after[0].nodeSize);
  return tr.setSelection(TextSelection.near(tr.doc.resolve(line1 + 1), 1));
}

/**
 * What typing `$` does here: `$x^2$` becomes inline maths, `$$x^2$$` an equation on its own line, and `\$` a dollar sign.
 * Null leaves the key to the editor (code, and anywhere maths can't go).
 */
export function typeDollar(state: EditorState): Transaction | null {
  const { $from, $to, from, empty } = state.selection;
  const math = state.schema.nodes.math;
  if (!$from.sameParent($to) || !$from.parent.isTextblock || !$from.parent.type.contentMatch.matchType(math)) return null;
  if ((state.storedMarks ?? $from.marks()).some((m) => m.type.name === "code")) return null;
  if (!empty) return plain(state, true);

  const start = $from.start();
  const read = (a: number, b: number) => state.doc.textBetween(a, b, undefined, (n) => (n.type.name === "hardBreak" ? "\n" : "\ufffc"));
  if (from > start && read(from - 1, from) === "\\") return state.tr.insertText("$", from - 1, from);

  const starts = (dollarKey.getState(state) ?? []).filter((p) => p >= start && p < from && read(p, p + 1) === "$");
  const open = Math.max(...starts);
  if (!starts.length) return plain(state, true);
  const body = read(open + 1, from);
  // A link or an equation in between: these dollars aren't a pair.
  if (body.length !== from - open - 1 || body.includes("\ufffc")) return plain(state, true);

  if (starts.includes(open - 1)) {
    const tex = body.endsWith("$") ? asTex(body.slice(0, -1)) : "";
    if (!tex) return plain(state, false);
    // A table cell holds no blocks: there it stays in the line.
    if ($from.node(-1).type.name === "blockContainer") return display(state, open - 1, tex);
    return closeHistory(state.tr).replaceWith(open - 1, from, math.create({ tex }));
  }
  if (!body) return plain(state, true); // the second of $$
  // Like "$5 and $10": a pair hugs its maths.
  if (/^\s|\s$/.test(body)) return plain(state, true);
  return closeHistory(state.tr).replaceWith(open, from, math.create({ tex: asTex(body) }));
}

export const DollarMath = Extension.create({
  name: "gaugeDollarMath",
  addProseMirrorPlugins() {
    return [
      new Plugin<number[]>({
        key: dollarKey,
        state: {
          init: () => [],
          apply(tr, value) {
            const add = (tr.getMeta(dollarKey) as Meta | undefined)?.add;
            if (!tr.docChanged) return value;
            const kept = value.map((p) => tr.mapping.mapResult(p, 1)).filter((r) => !r.deletedAfter).map((r) => r.pos);
            return add === undefined ? kept : [...kept, add];
          },
        },
        props: {
          handleTextInput(view, _from, _to, text) {
            if (text !== "$") return false;
            const tr = typeDollar(view.state);
            if (!tr) return false;
            view.dispatch(tr.scrollIntoView());
            return true;
          },
        },
      }),
    ];
  },
});
