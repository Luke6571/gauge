import { describe, expect, it } from "vitest";
import { ancestorIds, buildTree } from "./sidebar-tree";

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
