import { describe, expect, it } from "vitest";
import type { MapNode } from "./collapse";
import { colourForField, layoutGraph, RADIUS, seedPositions } from "./layout";

const n = (id: string, level: MapNode["level"], parent_id: string | null, x: number | null = null, y: number | null = null, pinned = false): MapNode => ({
  id,
  title: id,
  level,
  parent_id,
  x,
  y,
  pinned,
});

describe("seedPositions", () => {
  const nodes = [n("f", "field", null, 100, 50), n("t", "topic", "f"), n("c", "concept", "t"), n("g", "field", null)];

  it("keeps saved positions", () => {
    expect(seedPositions(nodes).get("f")).toEqual({ x: 100, y: 50 });
  });
  it("places a new child on a circle around its parent", () => {
    const p = seedPositions(nodes);
    const d = Math.hypot(p.get("t")!.x - 100, p.get("t")!.y - 50);
    expect(Math.abs(d - RADIUS[1])).toBeLessThan(1);
    const dc = Math.hypot(p.get("c")!.x - p.get("t")!.x, p.get("c")!.y - p.get("t")!.y);
    expect(Math.abs(dc - RADIUS[2])).toBeLessThan(1);
  });
  it("is deterministic", () => {
    expect([...seedPositions(nodes)]).toEqual([...seedPositions(nodes)]);
  });
  it("copes with a node whose parent is missing", () => {
    expect(seedPositions([n("x", "topic", "gone")]).get("x")).toBeTruthy();
  });
});

describe("layoutGraph", () => {
  it("never moves saved or pinned nodes", () => {
    const nodes = [n("f", "field", null, 0, 0, true), n("g", "field", null, 500, 0), n("t", "topic", "f"), n("u", "topic", "f")];
    const p = layoutGraph(nodes, []);
    expect(p.get("f")).toEqual({ x: 0, y: 0 });
    expect(p.get("g")).toEqual({ x: 500, y: 0 });
    expect(Number.isFinite(p.get("t")!.x)).toBe(true);
  });
});

describe("colourForField", () => {
  it("cycles through the palette", () => {
    expect(colourForField(0)).toMatch(/^#[0-9a-f]{6}$/i);
    expect(colourForField(10)).toBe(colourForField(0));
  });
});
