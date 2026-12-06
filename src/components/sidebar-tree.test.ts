import { describe, expect, it } from "vitest";
import { ancestorIds, buildTree, searchParticles } from "./sidebar-tree";

const n = (id: string, title: string, parent_id: string | null) => ({ id, title, parent_id, level: "topic" as const });

describe("buildTree", () => {
  it("nests by parent and sorts each level by title", () => {
    const tree = buildTree([n("t2", "Thermo", "f"), n("f", "Physics", null), n("t1", "Quantum", "f"), n("c", "Biology", null)]);
    expect(tree.map((t) => t.title)).toEqual(["Biology", "Physics"]);
    expect(tree[1].children.map((t) => t.title)).toEqual(["Quantum", "Thermo"]);
  });
  it("puts nodes whose parent is missing at the root", () => {
    expect(buildTree([n("x", "Orphan", "gone")]).map((t) => t.id)).toEqual(["x"]);
  });
});

describe("ancestorIds", () => {
  it("lists the parents of the current page so the tree can open to it", () => {
    const all = [n("f", "Physics", null), n("t", "Quantum", "f"), n("c", "Tunneling", "t")];
    expect(ancestorIds(all, "c")).toEqual(["t", "f"]);
  });
});

describe("buildTree order", () => {
  const n = (id: string, title: string, sort_order: number | null = null) =>
    ({ id, title, level: "topic", parent_id: null, sort_order }) as import("@/lib/types").GraphNode;
  it("puts chosen order first, then names", () => {
    const t = buildTree([n("a", "Alpha"), n("b", "Beta", 5), n("c", "Gamma", 2), n("d", "Delta", 5)]);
    expect(t.map((x) => x.id)).toEqual(["c", "b", "d", "a"]);
  });
});

describe("searchParticles", () => {
  const all = [n("f", "Physics", null), n("t", "Quantum", "f"), n("c", "Tunneling", "t"), n("d", "The quantum eraser", "t")];
  it("finds names by any part, whatever the case, those starting with it first, and says where they are", () => {
    expect(searchParticles(all, " QUANT ").map((r) => [r.title, r.where])).toEqual([
      ["Quantum", "Physics"],
      ["The quantum eraser", "Physics / Quantum"],
    ]);
  });
  it("finds nothing for a blank search", () => {
    expect(searchParticles(all, "  ")).toEqual([]);
  });
});
