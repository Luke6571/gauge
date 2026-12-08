import { describe, expect, it } from "vitest";
import type { MapNode } from "./collapse";
import { mapLines } from "./lines";

const node = (id: string, level: MapNode["level"], parent_id: string | null) => ({ id, title: id, level, parent_id, x: null, y: null, pinned: false }) as unknown as MapNode;
const nodes = [node("F", "field", null), node("G", "field", null), node("H", "topic", "F"), node("Q", "concept", "H"), node("L", "concept", "G")];
const at = new Map([["F", { x: -500, y: 0 }], ["G", { x: 500, y: 0 }], ["H", { x: -300, y: 0 }], ["Q", { x: -280, y: 10 }], ["L", { x: 400, y: 100 }]]);

describe("the map's field lines", () => {
  it("makes charges of fields, hadrons and leptons; neighbouring fields are opposite, and what a field holds is opposite to it", () => {
    const { centres } = mapLines(nodes, at, new Set(["F", "G"]));
    expect(centres.map((c) => [c.id, c.kind])).toEqual([["F", "field"], ["G", "field"], ["H", "hadron"], ["L", "lepton"]]);
    const q = Object.fromEntries(centres.map((c) => [c.id, c.q]));
    expect(q.F * q.G).toBeLessThan(0);
    expect(q.F * q.H).toBeLessThan(0);
  });
  it("leaves out unticked fields", () => expect(new Set(mapLines(nodes, at, new Set(["G"])).pieces.map((p) => p.field))).toEqual(new Set(["G"])));
  it("keeps every line where fields are far apart, and thins them where they come close", () => {
    const shown = (d: number) => {
      const places = new Map([...at].map(([id, p]) => [id, { x: p.x + (["F", "H", "Q"].includes(id) ? 500 - d / 2 : d / 2 - 500), y: p.y }]));
      const { pieces } = mapLines(nodes, places, new Set(["F", "G"]));
      return pieces.filter((p) => p.show > 0.5).length / pieces.length;
    };
    expect(shown(1400)).toBe(1);
    expect(shown(250)).toBeLessThan(0.9);
    expect(shown(120)).toBeLessThan(shown(250));
  });
  it("draws nothing for an empty map", () => expect(mapLines([], new Map(), new Set())).toEqual({ centres: [], pieces: [] }));
  it("stays quick with hundreds of particles", () => {
    const many = [...nodes.slice(0, 2), ...Array.from({ length: 400 }, (_, i) => node(`h${i}`, "topic", i % 2 ? "F" : "G"))];
    const places = new Map(many.map((n, i) => [n.id, at.get(n.id) ?? { x: Math.cos(i) * 600, y: Math.sin(i) * 600 }]));
    const t0 = performance.now();
    expect(mapLines(many, places, new Set(["F", "G"])).centres).toHaveLength(402);
    expect(performance.now() - t0).toBeLessThan(1000);
  });
});
