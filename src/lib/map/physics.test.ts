import { describe, expect, it } from "vitest";
import type { Depth, MapLink, MapNode } from "./collapse";
import { layoutGraph } from "./layout";
import { buildScene, interactionKind, neighboursOf, particleOf, type InteractionKind } from "./physics";

const node = (id: string, level: MapNode["level"], parent_id: string | null = null): MapNode => ({
  id, title: id, level, parent_id, x: null, y: null, pinned: false,
});
const link = (source: string, target: string): MapLink => ({ source, target, type: "mentions", colour: "#888" });

// a: T1 {q1 {d1}, q2}, lepton L1   ·   b: T2 {q3}
const nodes = [
  node("a", "field"), node("b", "field"),
  node("T1", "topic", "a"), node("T2", "topic", "b"),
  node("q1", "concept", "T1"), node("q2", "concept", "T1"), node("q3", "concept", "T2"),
  node("L1", "concept", "a"), node("d1", "detail", "q1"),
];
const links = [link("q1", "q2"), link("q1", "L1"), link("q2", "q3"), link("q1", "q3"), link("d1", "q3")];

const scene = (depth: Depth, extra: { fields?: Set<string> | null; kinds?: Set<InteractionKind> | null } = {}) =>
  buildScene({
    nodes, links, positions: layoutGraph(nodes), radii: new Map([["T1", 90], ["T2", 70]]), depth,
    expanded: new Set(), fields: extra.fields ?? null, kinds: extra.kinds ?? null,
  });
const kinds = (s: ReturnType<typeof scene>) =>
  Object.fromEntries(s.interactions.map((i) => [[i.source, i.target].sort().join("-"), `${i.kind}×${i.weight}`]));

describe("particleOf", () => {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  it.each([
    ["a", "field"], ["T1", "hadron"], ["q1", "quark"], ["L1", "lepton"], ["d1", "neutrino"],
  ])("%s is a %s", (id, p) => expect(particleOf(byId.get(id)!, byId)).toBe(p));
});

describe("interactionKind", () => {
  const s = scene(3);
  const n = (id: string) => [...s.nodes].find((x) => x.id === id)!;
  it("strong between quarks of one hadron", () => expect(interactionKind(n("q1"), n("q2"))).toBe("strong"));
  it("weak with a neutrino", () => expect(interactionKind(n("d1"), n("q3"))).toBe("weak"));
  it("electromagnetic between quarks of different hadrons", () => expect(interactionKind(n("q2"), n("q3"))).toBe("em"));
  it("electromagnetic between a quark and a lepton", () => expect(interactionKind(n("q1"), n("L1"))).toBe("em"));
});

describe("buildScene", () => {
  it("at Fields scale shows only fields joined by one Higgs line", () => {
    const s = scene(0);
    expect(s.nodes.map((n) => n.particle)).toEqual(["field", "field"]);
    expect(s.regions).toEqual([]);
    expect(kinds(s)).toEqual({ "a-b": "higgs×3" });
  });
  it("at Hadrons scale turns fields into regions and drops links into a field", () => {
    const s = scene(1);
    expect(s.regions.map((r) => r.id).sort()).toEqual(["a", "b"]);
    expect(s.regions.every((r) => r.radius >= 300)).toBe(true);
    expect(s.nodes.map((n) => n.particle).sort()).toEqual(["hadron", "hadron"]);
    expect(s.nodes.find((n) => n.id === "T1")!.children).toBe(2);
    expect(kinds(s)).toEqual({ "T1-T2": "em×3" });
  });
  it("at Particles scale binds quarks strongly and the rest electromagnetically", () => {
    const s = scene(2);
    expect(kinds(s)).toEqual({ "q1-q2": "strong×1", "L1-q1": "em×1", "q2-q3": "em×1", "q1-q3": "em×2" });
    expect(s.nodes.find((n) => n.id === "T1")!.radius).toBe(90);
  });
  it("at Neutrinos scale joins each neutrino to its source with a weak line", () => {
    const s = scene(3);
    expect(kinds(s)).toMatchObject({ "d1-q1": "weak×1", "d1-q3": "weak×1", "q1-q3": "em×1" });
  });
  it("drops links into a filtered-out field", () => {
    expect(kinds(scene(2, { fields: new Set(["a"]) }))).toEqual({ "q1-q2": "strong×1", "L1-q1": "em×1" });
  });
  it("keeps only the chosen interaction kinds", () => {
    expect(kinds(scene(2, { kinds: new Set(["strong"]) }))).toEqual({ "q1-q2": "strong×1" });
  });
  it("gives more energy to pages with more inside", () => {
    const s = scene(2);
    const e = (id: string) => s.nodes.find((n) => n.id === id)!.energy;
    expect(e("T1")).toBeGreaterThan(e("q2"));
    expect(s.nodes.every((n) => n.energy >= 0 && n.energy <= 1)).toBe(true);
  });
  it("handles an empty map", () => {
    const s = buildScene({ nodes: [], links: [], positions: new Map(), radii: new Map(), depth: 2, expanded: new Set(), fields: null, kinds: null });
    expect(s).toMatchObject({ nodes: [], regions: [], interactions: [], visibleCount: 0 });
  });
  it("builds a 600-page map quickly", () => {
    const big: MapNode[] = [];
    for (let f = 0; f < 6; f++) {
      big.push(node(`f${f}`, "field"));
      for (let t = 0; t < 10; t++) {
        big.push(node(`f${f}t${t}`, "topic", `f${f}`));
        for (let c = 0; c < 9; c++) big.push(node(`f${f}t${t}c${c}`, "concept", `f${f}t${t}`));
      }
    }
    const bigLinks = big.filter((n) => n.level === "concept").map((n, i, all) => link(n.id, all[(i * 7) % all.length].id));
    const positions = layoutGraph(big);
    const start = performance.now();
    buildScene({ nodes: big, links: bigLinks, positions, radii: new Map(), depth: 2, expanded: new Set(), fields: null, kinds: null });
    expect(performance.now() - start).toBeLessThan(50);
  });
});

describe("neighboursOf", () => {
  it("is the focus, its interaction partners, parent and children", () => {
    expect([...neighboursOf(scene(2), "q1")!].sort()).toEqual(["L1", "T1", "q1", "q2", "q3"]);
  });
  it("is null when the focused page is not on the map at this scale", () => {
    expect(neighboursOf(scene(0), "q1")).toBeNull();
    expect(neighboursOf(scene(0), null)).toBeNull();
  });
});

describe("field colours on the map", () => {
  it("every particle carries its field's chosen colour and the sidebar's order", () => {
    const withColour = nodes.map((n) => (n.id === "b" ? { ...n, colour: "#F27D66", sort_order: 0 } : n));
    const s = buildScene({ nodes: withColour, links, positions: layoutGraph(withColour), radii: new Map(), depth: 2, expanded: new Set(), fields: null, kinds: null });
    const q3 = s.nodes.find((n) => n.id === "q3")!;
    expect(q3.fieldColour).toBe("#F27D66");
    expect(q3.fieldIndex).toBe(0);
    expect(s.nodes.find((n) => n.id === "q1")!.fieldColour).toBeNull();
  });
});

describe("half-life on the map", () => {
  it("dims particles by freshness; fields and unknown dates stay bright", () => {
    const now = new Date("2026-12-05T00:00:00Z");
    const old = new Date(now.getTime() - 90 * 86_400_000).toISOString();
    const aged = nodes.map((n) => (n.id === "q1" || n.id === "a" ? { ...n, excited_at: old } : n));
    const s = buildScene({ nodes: aged, links, positions: layoutGraph(aged), radii: new Map(), depth: 3, expanded: new Set(), fields: null, kinds: null, now });
    const f = (id: string) => [...s.nodes, ...s.regions].find((x) => x.id === id)!.freshness;
    expect(f("q1")).toBeCloseTo(0.7);
    expect(f("a")).toBe(1);
    expect(f("q2")).toBe(1);
  });
});

describe("a neutrino under a hadron", () => {
  it("is drawn as a neutrino", () => {
    const withNu = [...nodes, node("n1", "detail", "T1")];
    const byId = new Map(withNu.map((n) => [n.id, n]));
    expect(particleOf(byId.get("n1")!, byId)).toBe("neutrino");
    const s = buildScene({ nodes: withNu, links, positions: layoutGraph(withNu), radii: new Map(), depth: 3, expanded: new Set(), fields: null, kinds: null });
    expect(s.nodes.find((n) => n.id === "n1")?.particle).toBe("neutrino");
  });
});
