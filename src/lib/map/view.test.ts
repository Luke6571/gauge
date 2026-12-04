import { describe, expect, it } from "vitest";
import type { MapNode } from "./collapse";
import { ancestorsOf, descendantsOf, dragGroup, LEVEL_LABEL, nodeSize, searchNodes } from "./view";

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
