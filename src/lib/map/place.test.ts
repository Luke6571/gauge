import { describe, expect, it } from "vitest";
import type { MapNode } from "./collapse";
import { buildScene } from "./physics";
import { placeAt } from "./place";

const node = (id: string, level: MapNode["level"], parent_id: string | null, x: number, y: number): MapNode => ({
  id, title: `T-${id}`, level, parent_id, x, y, pinned: true,
});
const nodes = [node("F", "field", null, 0, 0), node("H", "topic", "F", 0, 0), node("Q", "concept", "H", 10, 0), node("G", "field", null, 3000, 0)];
const positions = new Map(nodes.map((n) => [n.id, { x: n.x!, y: n.y! }]));
const scene = (depth: 0 | 1 | 2) => buildScene({ nodes, links: [], positions, radii: new Map([["H", 80]]), depth, expanded: new Set(), fields: null, kinds: null });

describe("placeAt", () => {
  it("inside a hadron: a quark in that hadron", () => {
    expect(placeAt(scene(2), 30, 20)).toEqual({ parent: { id: "H", title: "T-H", kind: "hadron" }, kinds: ["quark"], defaultKind: "quark" });
  });
  it("inside a field but outside its hadrons: a hadron or lepton in that field", () => {
    expect(placeAt(scene(1), 0, 200)).toEqual({ parent: { id: "F", title: "T-F", kind: "field" }, kinds: ["hadron", "lepton"], defaultKind: "hadron" });
  });
  it("outside every field: a new field", () => {
    expect(placeAt(scene(1), 1500, 1500)).toEqual({ parent: null, kinds: ["field"], defaultKind: "field" });
  });
  it("at the Fields scale, where regions aren't drawn: always a new field", () => {
    expect(placeAt(scene(0), 0, 200)).toEqual({ parent: null, kinds: ["field"], defaultKind: "field" });
  });
});
