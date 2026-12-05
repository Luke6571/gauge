import { describe, expect, it } from "vitest";
import { extractLinks } from "./links";
import { ensureTabsShape, tabsBlock } from "./tabs-shape";

type B = { id: string; type: string; props: Record<string, unknown>; content?: unknown; children: B[] };
const p = (id: string, children: B[] = []): B => ({ id, type: "paragraph", props: {}, content: [{ type: "text", text: id, styles: {} }], children });
const tab = (id: string, title: string, children: B[]): B => ({ id, type: "tab", props: { title }, children });
const tabs = (id: string, children: B[]): B => ({ id, type: "tabs", props: {}, children });
const ids = (blocks: B[]): unknown => blocks.map((b) => (b.children.length ? { [b.id]: ids(b.children) } : b.id));

describe("ensureTabsShape", () => {
  it("leaves a document without tabs unchanged", () => {
    const doc = [p("a", [p("a1")]), { id: "q", type: "particlePage", props: { nodeId: "x" }, children: [] }, p("b")];
    const r = ensureTabsShape(doc);
    expect(r.changed).toBe(false);
    expect(r.content).toEqual(doc);
  });
  it("leaves a well-formed tabs block unchanged", () => {
    const doc = [tabs("T", [tab("t1", "Definition", [p("x")]), tab("t2", "Proof", [p("y")])])];
    expect(ensureTabsShape(doc)).toEqual({ content: doc, changed: false });
  });
  it("moves a stray block inside tabs into the last tab", () => {
    const r = ensureTabsShape([tabs("T", [tab("t1", "A", [p("x")]), p("stray"), tab("t2", "B", [p("y")])])]);
    expect(r.changed).toBe(true);
    expect(ids(r.content as B[])).toEqual([{ T: [{ t1: ["x"] }, { t2: ["y", "stray"] }] }]);
  });
  it("unwraps a tab outside tabs", () => {
    const r = ensureTabsShape([p("a"), tab("t", "Lost", [p("x"), p("y")]), p("b")]);
    expect(ids(r.content as B[])).toEqual(["a", "x", "y", "b"]);
  });
  it("removes an empty tabs block, keeping anything that was in it", () => {
    expect(ids(ensureTabsShape([p("a"), tabs("T", [])]).content as B[])).toEqual(["a"]);
    expect(ids(ensureTabsShape([tabs("T", [p("kept")])]).content as B[])).toEqual(["kept"]);
  });
  it("gives an empty tab a paragraph so it can be typed in", () => {
    const r = ensureTabsShape([tabs("T", [tab("t1", "A", [])])]);
    expect((r.content as B[])[0].children[0].children).toHaveLength(1);
    expect((r.content as B[])[0].children[0].children[0].type).toBe("paragraph");
  });
  it("keeps quark blocks and neutrino lines where they are", () => {
    const doc = [{ id: "q", type: "particlePage", props: { nodeId: "x" }, children: [] }, tabs("T", [tab("t1", "A", [p("x")])]), p("nu")];
    expect(ensureTabsShape(doc).content).toEqual(doc);
  });
});

describe("tabsBlock", () => {
  it("makes a tabs block with one empty paragraph per tab", () => {
    const b = tabsBlock(["Definition", "Example", "Proof"]) as B;
    expect(b.type).toBe("tabs");
    expect(b.children.map((t) => [t.type, t.props.title, t.children.length, t.children[0].type])).toEqual([
      ["tab", "Definition", 1, "paragraph"],
      ["tab", "Example", 1, "paragraph"],
      ["tab", "Proof", 1, "paragraph"],
    ]);
    expect(ensureTabsShape([b]).changed).toBe(false);
  });
});

describe("links inside tabs", () => {
  it("are found like any others", () => {
    const nl = { type: "nodeLink", props: { targetId: "Z", targetBlockId: "" }, content: [{ type: "text", text: "zeta" }] };
    const doc = [tabs("T", [tab("t1", "A", [{ id: "w", type: "paragraph", props: {}, content: [nl], children: [] }])])];
    expect(extractLinks(doc).map((l) => [l.targetId, l.blockId])).toEqual([["Z", "w"]]);
  });
});
