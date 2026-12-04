import { Schema } from "prosemirror-model";
import { describe, expect, it } from "vitest";
import { segmentsFromDoc } from "./suggestion-segments";

// A tiny stand-in for BlockNote's ProseMirror schema: blockContainer(id) > paragraph > text | nodeLink > text.
const s = new Schema({
  nodes: {
    doc: { content: "blockContainer+" },
    blockContainer: { content: "paragraph", attrs: { id: { default: "" } } },
    paragraph: { content: "inline*" },
    nodeLink: { inline: true, group: "inline", content: "text*" },
    text: { group: "inline" },
  },
  marks: { bold: {} },
});
const block = (id: string, ...inline: ReturnType<typeof s.text>[]) =>
  s.node("blockContainer", { id }, [s.node("paragraph", null, inline)]);

describe("segmentsFromDoc", () => {
  it("gives each block's text with its document position and block id", () => {
    const doc = s.node("doc", null, [block("a", s.text("Stars fuse")), block("b", s.text("via tunneling"))]);
    const segs = segmentsFromDoc(doc);
    expect(segs.map((g) => [g.text, g.blockId, g.inLink])).toEqual([
      ["Stars fuse", "a", false],
      ["via tunneling", "b", false],
    ]);
    for (const g of segs) expect(doc.textBetween(g.pos, g.pos + g.text.length)).toBe(g.text);
  });

  it("joins text split by formatting so a phrase across bold and plain still matches", () => {
    const doc = s.node("doc", null, [block("a", s.text("quantum ", [s.mark("bold")]), s.text("tunneling"))]);
    expect(segmentsFromDoc(doc).map((g) => g.text)).toEqual(["quantum tunneling"]);
  });

  it("marks text that is already inside a page link", () => {
    const doc = s.node("doc", null, [block("a", s.text("see "), s.node("nodeLink", null, [s.text("tunneling")]) as never)]);
    expect(segmentsFromDoc(doc).map((g) => [g.text, g.inLink])).toEqual([
      ["see ", false],
      ["tunneling", true],
    ]);
  });
});
