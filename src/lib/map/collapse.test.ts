import { describe, expect, it } from "vitest";
import { collapseGraph, depthForRatio, fieldOf, type MapLink, type MapNode } from "./collapse";

const node = (id: string, level: MapNode["level"], parent_id: string | null): MapNode => ({
  id,
  title: id,
  level,
  parent_id,
  x: null,
  y: null,
  pinned: false,
});

// Physics ─ QM ─ Tunneling ─ WKB(detail)      Astro ─ Stars ─ Fusion
const nodes = [
  node("phys", "field", null),
  node("qm", "topic", "phys"),
  node("tun", "concept", "qm"),
  node("wkb", "detail", "tun"),
  node("qm2", "topic", "phys"),
  node("astro", "field", null),
  node("stars", "topic", "astro"),
  node("fusion", "concept", "stars"),
];
const link = (source: string, target: string, type = "mentions"): MapLink => ({ source, target, type, colour: "#2563eb" });

describe("depthForRatio", () => {
  it("maps camera zoom to the level shown", () => {
    expect(depthForRatio(1)).toBe(0);
    expect(depthForRatio(0.5)).toBe(1);
    expect(depthForRatio(0.2)).toBe(2);
    expect(depthForRatio(0.05)).toBe(3);
  });
});

describe("fieldOf", () => {
  it("finds each node's field", () => {
    const f = fieldOf(nodes);
    expect(f.get("wkb")).toBe("phys");
    expect(f.get("fusion")).toBe("astro");
  });
});

describe("collapseGraph", () => {
  const ids = (r: ReturnType<typeof collapseGraph>) => r.visible.map((n) => n.id).sort();

  it("shows only fields when zoomed out", () => {
    expect(ids(collapseGraph(nodes, [], { depth: 0, expanded: new Set() }))).toEqual(["astro", "phys"]);
  });

  it("merges a concept-to-concept link onto the two fields when zoomed out", () => {
    const r = collapseGraph(nodes, [link("fusion", "tun")], { depth: 0, expanded: new Set() });
    expect(r.edges).toEqual([{ key: "astro→phys", source: "astro", target: "phys", weight: 1, types: ["mentions"] }]);
  });

  it("adds up several links between the same visible pair", () => {
    const r = collapseGraph(nodes, [link("fusion", "tun"), link("stars", "wkb")], { depth: 0, expanded: new Set() });
    expect(r.edges[0].weight).toBe(2);
  });

  it("drops links that fall inside one visible node (no self-loops)", () => {
    const r = collapseGraph(nodes, [link("wkb", "qm2")], { depth: 0, expanded: new Set() });
    expect(r.edges).toEqual([]);
  });

  it("shows the real endpoints once zoomed in far enough", () => {
    const r = collapseGraph(nodes, [link("fusion", "tun")], { depth: 2, expanded: new Set() });
    expect(r.edges.map((e) => e.key)).toEqual(["fusion→tun"]);
    expect(ids(r)).toContain("tun");
    expect(ids(r)).not.toContain("wkb");
  });

  it("expanding a visible node reveals its children without zooming", () => {
    expect(ids(collapseGraph(nodes, [], { depth: 0, expanded: new Set(["phys"]) }))).toEqual(["astro", "phys", "qm", "qm2"]);
  });

  it("expanding a hidden node does nothing", () => {
    expect(ids(collapseGraph(nodes, [], { depth: 0, expanded: new Set(["tun"]) }))).toEqual(["astro", "phys"]);
  });

  it("filtering out a field hides its nodes and every edge touching it", () => {
    const r = collapseGraph(nodes, [link("fusion", "tun")], { depth: 2, expanded: new Set(), fields: new Set(["phys"]) });
    expect(ids(r)).toEqual(["phys", "qm", "qm2", "tun"]);
    expect(r.edges).toEqual([]);
  });

  it("link-type toggles remove those links before merging", () => {
    const r = collapseGraph(nodes, [link("fusion", "tun", "uses"), link("stars", "qm")], {
      depth: 0,
      expanded: new Set(),
      types: new Set(["mentions"]),
    });
    expect(r.edges).toEqual([expect.objectContaining({ weight: 1, types: ["mentions"] })]);
  });

  it("draws parent→child lines only between visible nodes", () => {
    const r = collapseGraph(nodes, [], { depth: 1, expanded: new Set() });
    expect(r.hierarchy.map((h) => `${h.source}>${h.target}`).sort()).toEqual(["astro>stars", "phys>qm", "phys>qm2"]);
  });

  it("ignores links to nodes it doesn't know", () => {
    expect(collapseGraph(nodes, [link("ghost", "tun")], { depth: 2, expanded: new Set() }).edges).toEqual([]);
  });
});
