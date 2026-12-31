import { describe, expect, it } from "vitest";
import type { MapNode } from "./collapse";
import { hadronRadii, layoutGraph, mergePositions, RADIUS, roomScale, seedPositions } from "./layout";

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
  const nodes = [n("f", "field", null, 100, 50, true), n("t", "topic", "f"), n("c", "concept", "t"), n("g", "field", null)];

  it("keeps positions the user pinned by dragging", () => {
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
  it("never moves pinned nodes, but re-places unpinned ones", () => {
    const nodes = [n("f", "field", null, 0, 0, true), n("g", "field", null, 500, 0), n("t", "topic", "f"), n("u", "topic", "f")];
    const p = layoutGraph(nodes);
    expect(p.get("f")).toEqual({ x: 0, y: 0 });
    expect(p.get("g")).not.toEqual({ x: 500, y: 0 });
    expect(Number.isFinite(p.get("t")!.x)).toBe(true);
  });
});

describe("nesting", () => {
  // 3 fields × 3 topics × 4 concepts
  const nodes: MapNode[] = [];
  for (const f of ["A", "B", "C"]) {
    nodes.push(n(f, "field", null));
    for (let t = 0; t < 3; t++) {
      nodes.push(n(`${f}${t}`, "topic", f));
      for (let c = 0; c < 4; c++) nodes.push(n(`${f}${t}c${c}`, "concept", `${f}${t}`));
    }
  }
  const p = layoutGraph(nodes);
  const d = (a: string, b: string) => Math.hypot(p.get(a)!.x - p.get(b)!.x, p.get(a)!.y - p.get(b)!.y);

  it("keeps each concept nearer its own topic than any other topic", () => {
    for (const c of nodes.filter((x) => x.level === "concept")) {
      const own = d(c.id, c.parent_id!);
      for (const t of nodes.filter((x) => x.level === "topic" && x.id !== c.parent_id)) expect(own).toBeLessThan(d(c.id, t.id));
    }
  });
  it("keeps fields much further apart than a field is from its topics", () => {
    expect(d("A", "B")).toBeGreaterThan(2 * d("A", "A0"));
  });
  it("spreads siblings out so they don't sit on top of each other", () => {
    expect(d("A0c0", "A0c1")).toBeGreaterThan(RADIUS[2] / 2);
  });
  it("gives a crowded parent a bigger circle", () => {
    const many = [n("F", "field", null), ...Array.from({ length: 40 }, (_, i) => n(`t${i}`, "topic", "F"))];
    const q = layoutGraph(many);
    expect(Math.hypot(q.get("t0")!.x - q.get("F")!.x, q.get("t0")!.y - q.get("F")!.y)).toBeGreaterThan(RADIUS[1] * 2);
  });
});

describe("adding a page later", () => {
  it("never lands on top of an existing sibling", () => {
    const before = [n("F", "field", null), n("b", "topic", "F"), n("c", "topic", "F")];
    const placed = layoutGraph(before);
    // Previously placed siblings come back with their old (unpinned) positions saved; a new one sorts first.
    const after = [
      ...before.map((x) => ({ ...x, x: placed.get(x.id)!.x, y: placed.get(x.id)!.y })),
      { ...n("a", "topic", "F"), title: "a" },
    ];
    const q = layoutGraph(after);
    for (const s of ["b", "c"]) expect(Math.hypot(q.get("a")!.x - q.get(s)!.x, q.get("a")!.y - q.get(s)!.y)).toBeGreaterThan(RADIUS[1] / 2);
  });
});



describe("hadrons and neutrinos", () => {
  const nodes = [
    n("f", "field", null), n("t", "topic", "f"), n("e", "topic", "f"),
    n("q1", "concept", "t"), n("q2", "concept", "t"), n("q3", "concept", "t"),
    n("d1", "detail", "q1"), n("d2", "detail", "q1"),
  ];
  const p = layoutGraph(nodes);
  const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

  it("gives a topic with no concepts the smallest hadron", () => expect(hadronRadii(nodes, p).get("e")).toBe(60));
  it("encloses every quark in its hadron", () => {
    const r = hadronRadii(nodes, p).get("t")!;
    for (const q of ["q1", "q2", "q3"]) expect(dist(p.get(q)!, p.get("t")!)).toBeLessThan(r);
  });
  it("grows the hadron around a quark dragged far away", () => {
    const moved = new Map(p);
    const t = p.get("t")!;
    moved.set("q2", { x: t.x + 500, y: t.y });
    expect(hadronRadii(nodes, moved).get("t")).toBeGreaterThanOrEqual(528);
  });
  it("sends neutrinos outward, away from the hadron centre", () => {
    const t = p.get("t")!;
    for (const d of ["d1", "d2"]) expect(dist(p.get(d)!, t)).toBeGreaterThan(dist(p.get("q1")!, t));
  });
});

describe("mergePositions", () => {
  const n = (id: string, x: number | null = null, y: number | null = null, pinned = false) =>
    ({ id, title: id, level: "field", parent_id: null, x, y, pinned }) as MapNode;
  it("keeps what is shown, places a pinned newcomer where it was made, and drops the gone", () => {
    const before = new Map([["a", { x: 1, y: 2 }], ["gone", { x: 9, y: 9 }]]);
    const next = mergePositions(before, [n("a", 50, 50), n("new", 300, 400, true), n("free")]);
    expect(next.get("a")).toEqual({ x: 1, y: 2 });
    expect(next.get("new")).toEqual({ x: 300, y: 400 });
    expect(next.has("free")).toBe(true);
    expect(next.has("gone")).toBe(false);
  });
});

describe("roomScale", () => {
  it("is 1 on a small map and shrinks as the map widens", () => {
    expect(roomScale([])).toBe(1);
    expect(roomScale([{ x: 0, y: 0 }, { x: 2500, y: 100 }])).toBe(1);
    expect(roomScale([{ x: 0, y: 0 }, { x: 100, y: 12000 }])).toBeCloseTo(0.25);
  });
});
