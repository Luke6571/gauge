import { Schema } from "prosemirror-model";
import { EditorState } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { findSuggestionRange, suggestionsKey, suggestionsPlugin, type PendingSuggestion } from "./suggestions";

const s = new Schema({
  nodes: {
    doc: { content: "blockContainer+" },
    blockContainer: { content: "paragraph", attrs: { id: { default: "" } } },
    paragraph: { content: "inline*" },
    text: { group: "inline" },
  },
});
const sug: PendingSuggestion = { id: "L1", phrase: "tunneling", blockId: "b1", targetId: "T", targetBlockId: "", targetTitle: "Quantum tunneling", rationale: "" };

describe("findSuggestionRange", () => {
  it("follows the phrase when text is typed before it, so Accept links the right words", () => {
    const doc = s.node("doc", null, [s.node("blockContainer", { id: "b1" }, [s.node("paragraph", null, [s.text("via tunneling")])])]);
    let state = EditorState.create({ schema: s, doc, plugins: [suggestionsPlugin(() => {})] });
    state = state.apply(state.tr.setMeta(suggestionsKey, [sug]));
    const before = findSuggestionRange(state, "L1")!;
    expect(state.doc.textBetween(before.from, before.to)).toBe("tunneling");

    state = state.apply(state.tr.insertText("protons ", 2));
    const after = findSuggestionRange(state, "L1")!;
    expect(after.from).toBe(before.from + 8);
    expect(state.doc.textBetween(after.from, after.to)).toBe("tunneling");
  });

  it("is null once the phrase is edited away", () => {
    const doc = s.node("doc", null, [s.node("blockContainer", { id: "b1" }, [s.node("paragraph", null, [s.text("via tunneling")])])]);
    let state = EditorState.create({ schema: s, doc, plugins: [suggestionsPlugin(() => {})] });
    state = state.apply(state.tr.setMeta(suggestionsKey, [sug]));
    state = state.apply(state.tr.delete(7, 13));
    expect(findSuggestionRange(state, "L1")).toBeNull();
  });
});
