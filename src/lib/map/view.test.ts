import { describe, expect, it } from "vitest";
import type { MapNode } from "./collapse";
import { linksBehind, ancestorsOf, descendantsOf, dragGroup, LEVEL_LABEL, nodeSize, searchNodes } from "./view";

const n = (id: string, title: string, level: MapNode["level"], parent_id: string | null): MapNode => ({
  id, title, level, parent_id, x: null, y: null, pinned: false,
});
const nodes = [n("p", "Physics", "field", null), n("q", "Quantum mechanics", "topic", "p"), n("t", "Quantum tunneling", "concept", "q")];

describe("searchNodes", () => {
  it("matches titles case-insensitively, prefix matches first, at most 8", () => {
    expect(searchNodes(nodes, "tunn").map((x) => x.id)).toEqual(["t"]);
    expect(searchNodes(nodes, "QUANTUM").map((x) => x.id)).toEqual(["q", "t"]);
    expect(searchNodes(nodes, "  ")).toEqual([]);
    expect(searchNodes(nodes, "mech tun")).toEqual([]);
  });
});

describe("ancestorsOf", () => {
  it("lists parents up to the field", () => {
    expect(ancestorsOf(nodes, "t")).toEqual(["q", "p"]);
    expect(ancestorsOf(nodes, "p")).toEqual([]);
  });
});

describe("nodeSize", () => {
  it("fields are biggest, and more children make a node bigger", () => {
    expect(nodeSize("field", 0)).toBeGreaterThan(nodeSize("topic", 0));
    expect(nodeSize("concept", 0)).toBeGreaterThan(nodeSize("detail", 0));
    expect(nodeSize("topic", 20)).toBeGreaterThan(nodeSize("topic", 0));
  });
});

describe("LEVEL_LABEL", () => {
  it("names what each zoom depth shows", () => {
    expect(LEVEL_LABEL).toEqual(["fields", "topics", "concepts", "details"]);
  });
});

describe("dragging", () => {
  const tree = [...nodes, n("w", "WKB", "detail", "t"), n("o", "Other", "field", null)];
  it("a node's whole branch moves with it", () => {
    expect(descendantsOf(tree, "q").sort()).toEqual(["t", "w"]);
    expect(dragGroup(tree, "p").sort()).toEqual(["p", "q", "t", "w"]);
  });
});

describe("linksBehind", () => {
  const n = (id: string, parent_id: string | null): MapNode => ({ id, title: id, level: "concept", parent_id, x: null, y: null, pinned: false });
  const l = (source: string, target: string) => ({ source, target, type: "mentions", colour: "" });
  it("lists the links a line stands for, whichever way they point", () => {
    const nodes = [n("A", null), n("a1", "A"), n("a2", "A"), n("B", null), n("b1", "B"), n("C", null)];
    const links = [l("a1", "b1"), l("B", "a2"), l("a1", "a2"), l("a1", "C")];
    expect(linksBehind(nodes, links, new Set(["A", "B", "C"]), "A", "B")).toEqual([
      { from: "a1", to: "b1" },
      { from: "a2", to: "B" },
    ]);
  });
});
