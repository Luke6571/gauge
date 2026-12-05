import { describe, expect, it } from "vitest";
import { ensureNeutrinoLines, ensureQuarkBlocks, highlightedIds, highlightLine, notHighlightedIn, pageBlock, pageBlockIds } from "./note-blocks";

const para = (text: string) => ({ id: `b-${text}`, type: "paragraph", props: {}, content: [{ type: "text", text, styles: {} }], children: [] });
const linked = (targetId: string, words: string) => ({
  id: `l-${targetId}`,
  type: "paragraph",
  props: {},
  content: [{ type: "nodeLink", props: { targetId, targetBlockId: "", label: words }, content: [{ type: "text", text: words, styles: {} }] }],
  children: [],
});

describe("highlightLine", () => {
  it("is a paragraph with the prefix and the target's name as highlighted words", () => {
    const b = highlightLine("See also: ", { id: "x", title: "Born rule" }) as { type: string; content: { type: string; props?: { targetId: string } }[] };
    expect(b.type).toBe("paragraph");
    expect(b.content[0]).toMatchObject({ type: "text", text: "See also: " });
    expect(b.content[1]).toMatchObject({ type: "nodeLink", props: { targetId: "x", label: "Born rule" } });
    expect(highlightedIds([b])).toEqual(new Set(["x"]));
  });
});

describe("ensureNeutrinoLines", () => {
  it("adds a line for each neutrino with no words in the note", () => {
    const { content, changed } = ensureNeutrinoLines([para("hello"), linked("n1", "two by two")], [
      { id: "n1", title: "2x2 determinant" },
      { id: "n2", title: "Trace" },
    ]);
    expect(changed).toBe(true);
    expect(content).toHaveLength(3);
    expect(highlightedIds(content)).toEqual(new Set(["n1", "n2"]));
  });
  it("finds highlights in nested blocks and table cells", () => {
    const nested = { ...para("outer"), children: [linked("n1", "x")] };
    const table = {
      id: "t",
      type: "table",
      props: {},
      content: { type: "tableContent", rows: [{ cells: [[{ type: "nodeLink", props: { targetId: "n2" }, content: [] }]] }] },
      children: [],
    };
    const r = ensureNeutrinoLines([nested, table], [{ id: "n1", title: "A" }, { id: "n2", title: "B" }]);
    expect(r.changed).toBe(false);
  });
  it("does nothing the second time", () => {
    const once = ensureNeutrinoLines([para("hi")], [{ id: "n1", title: "A" }]).content;
    const twice = ensureNeutrinoLines(once, [{ id: "n1", title: "A" }]);
    expect(twice.changed).toBe(false);
    expect(twice.content).toBe(once);
  });
});

describe("ensureQuarkBlocks", () => {
  it("appends a block for each quark without one, keeping existing order", () => {
    const start = [pageBlock("q2"), para("text"), pageBlock("q1")];
    const { content, changed } = ensureQuarkBlocks(start, ["q1", "q2", "q3"]);
    expect(changed).toBe(true);
    expect(pageBlockIds(content)).toEqual(["q2", "q1", "q3"]);
  });
  it("drops the block of a quark that left the hadron", () => {
    const { content, changed } = ensureQuarkBlocks([pageBlock("q1"), para("x"), pageBlock("gone")], ["q1"]);
    expect(changed).toBe(true);
    expect(pageBlockIds(content)).toEqual(["q1"]);
    expect(content).toHaveLength(2);
  });
  it("does nothing when every quark has exactly its block", () => {
    const start = [pageBlock("q1")];
    expect(ensureQuarkBlocks(start, ["q1"])).toEqual({ content: start, changed: false });
  });
});

describe("notHighlightedIn", () => {
  it("drops a neutrino whose words are in a sibling neutrino's note (made from that neutrino's peek)", () => {
    const list = [{ id: "a", title: "A" }, { id: "b", title: "B" }];
    expect(notHighlightedIn(list, [[linked("b", "the b words")]])).toEqual([{ id: "a", title: "A" }]);
    expect(notHighlightedIn(list, [])).toEqual(list);
  });
});
