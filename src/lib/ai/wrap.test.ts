import { describe, expect, it } from "vitest";
import { findPhrase, wrapPhrase, sentenceAround } from "./wrap";

const link = { targetId: "T", targetBlockId: "h1", label: "Quantum Tunneling" };
const para = (id: string, text: string, styles = {}) => ({ id, type: "paragraph", props: {}, content: [{ type: "text", text, styles }], children: [] });

describe("wrapPhrase", () => {
  it("turns the phrase into a link, keeping the text around it and the user's casing", () => {
    const out = wrapPhrase([para("b1", "Protons fuse via Quantum tunneling here.", { bold: true })], "b1", "quantum tunneling", link)!;
    expect(out[0].content).toEqual([
      { type: "text", text: "Protons fuse via ", styles: { bold: true } },
      { type: "nodeLink", props: { targetId: "T", targetBlockId: "h1", label: "Quantum Tunneling" }, content: [{ type: "text", text: "Quantum tunneling", styles: { bold: true } }] },
      { type: "text", text: " here.", styles: { bold: true } },
    ]);
  });
  it("looks in nested blocks and falls back to anywhere in the page when the block is gone", () => {
    const doc = [{ id: "x", type: "paragraph", content: [], children: [para("b2", "tunneling")] }];
    expect(wrapPhrase(doc, "missing", "tunneling", link)![0].children[0].content[0].type).toBe("nodeLink");
  });
  it("does not touch text that is already a link", () => {
    const doc = [{ id: "b1", type: "paragraph", content: [{ type: "nodeLink", props: { targetId: "Z" }, content: [{ type: "text", text: "tunneling" }] }], children: [] }];
    expect(wrapPhrase(doc, "b1", "tunneling", link)).toBeNull();
  });
  it("returns null when the phrase is no longer there", () => {
    expect(wrapPhrase([para("b1", "something else")], "b1", "tunneling", link)).toBeNull();
  });
});

describe("findPhrase", () => {
  it("says whether the phrase is still in the page", () => {
    expect(findPhrase([para("b1", "Gamow peak")], "gamow PEAK")).toBe(true);
    expect(findPhrase([para("b1", "Gamow peak")], "tunnel")).toBe(false);
  });
});

describe("sentenceAround", () => {
  const p = (id: string, text: string) => ({ id, type: "paragraph", content: [{ type: "text", text, styles: {} }] });
  it("gives the sentence the words are in", () =>
    expect(sentenceAround([p("a", "First. The Spin of it matters. Last.")], "a", "spin")).toEqual({ before: "The ", phrase: "Spin", after: " of it matters." }));
  it("looks elsewhere when the block has lost them, and gives up quietly when they are gone", () => {
    expect(sentenceAround([p("a", "Nothing"), p("b", "spin")], "a", "spin")).toEqual({ before: "", phrase: "spin", after: "" });
    expect(sentenceAround([p("a", "Nothing")], "a", "spin")).toEqual({ before: "", phrase: "spin", after: "" });
  });
  it("shortens a very long sentence", () => expect(sentenceAround([p("a", `${"long ".repeat(80)}spin`)], "a", "spin").before.length).toBeLessThan(145));
});
