import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import type { Node as PMNode } from "@tiptap/pm/model";
import { matchSuggestions } from "./suggestion-match";
import { segmentsFromDoc } from "./suggestion-segments";

/** A link Claude suggested for this page, waiting for a yes or no. */
export type PendingSuggestion = {
  id: string;
  phrase: string;
  blockId: string;
  targetId: string;
  targetBlockId: string;
  targetTitle: string;
  rationale: string;
};
export type OpenSuggestion = { suggestion: PendingSuggestion; from: number; to: number; top: number; above: number; left: number };

type State = { list: PendingSuggestion[]; deco: DecorationSet };
export const suggestionsKey = new PluginKey<State>("gauge-suggestions");

function decorate(doc: PMNode, list: PendingSuggestion[]): DecorationSet {
  const hits = matchSuggestions(segmentsFromDoc(doc), list);
  return DecorationSet.create(
    doc,
    hits.map((h) => Decoration.inline(h.from, h.to, { class: "gauge-suggestion", "data-suggestion-id": h.id }, { id: h.id })),
  );
}

/** Dotted highlight on each suggested phrase; clicking one calls `onOpen` with where it is. */
export function suggestionsPlugin(onOpen: (open: OpenSuggestion) => void) {
  return new Plugin<State>({
    key: suggestionsKey,
    state: {
      init: () => ({ list: [], deco: DecorationSet.empty }),
      apply(tr, value, _old, next: EditorState) {
        const list = tr.getMeta(suggestionsKey) as PendingSuggestion[] | undefined;
        if (list) return { list, deco: decorate(next.doc, list) };
        return tr.docChanged ? { list: value.list, deco: decorate(next.doc, value.list) } : value;
      },
    },
    props: {
      decorations: (state) => suggestionsKey.getState(state)?.deco,
      handleClick(view: EditorView, pos: number) {
        const st = suggestionsKey.getState(view.state);
        const hit = st?.deco.find(pos, pos).find((d) => d.from <= pos && pos <= d.to);
        const suggestion = hit && st!.list.find((s) => s.id === (hit.spec as { id: string }).id);
        if (!hit || !suggestion) return false;
        const at = view.coordsAtPos(hit.from);
        onOpen({ suggestion, from: hit.from, to: hit.to, top: at.bottom + 6, above: at.top - 6, left: at.left });
        return false;
      },
    },
  });
}

/** Where suggestion `id` is highlighted now (positions follow edits), or null if its words are gone. */
export function findSuggestionRange(state: EditorState, id: string): { from: number; to: number } | null {
  const hit = suggestionsKey
    .getState(state)
    ?.deco.find(undefined, undefined, (spec) => (spec as { id?: string }).id === id)[0];
  return hit ? { from: hit.from, to: hit.to } : null;
}

/** Replace the plugin's list of pending suggestions (re-highlights the page). */
export function setSuggestions(view: EditorView, list: PendingSuggestion[]) {
  view.dispatch(view.state.tr.setMeta(suggestionsKey, list));
}
