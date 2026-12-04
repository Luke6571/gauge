import { describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "../../test/fakes/supabase";

vi.mock("@/lib/storage", () => ({ deleteObject: async () => {} }));

import type { MapLink, MapNode } from "./map/collapse";
import { layoutGraph } from "./map/layout";
import { buildScene } from "./map/physics";
import { kindsUnder, levelOf } from "./particles";
import { hasSamples, loadSamples, removeSamples, SAMPLE } from "./samples";

const keys = new Map(SAMPLE.nodes.map((n) => [n.key, n]));

describe("the sample universe", () => {
  it("puts every particle where its kind is allowed", () => {
    for (const n of SAMPLE.nodes) {
      const parent = n.parent ? keys.get(n.parent) : null;
      expect(parent, `${n.key}'s parent`).not.toBeUndefined();
      expect(kindsUnder(parent?.kind ?? null), `${n.key} under ${n.parent}`).toContain(n.kind);
    }
  });
  it("fits the database's limits", () => {
    for (const n of SAMPLE.nodes) {
      expect((n.symbol ?? "").length, `${n.key} symbol`).toBeLessThanOrEqual(16);
      expect((n.description ?? "").length, `${n.key} description`).toBeLessThanOrEqual(500);
      if (n.colour) expect(n.colour).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });
  it("has unique titles and valid link ends", () => {
    expect(new Set(SAMPLE.nodes.map((n) => n.title)).size).toBe(SAMPLE.nodes.length);
    for (const l of SAMPLE.links) {
      expect(keys.has(l.from), l.from).toBe(true);
      expect(keys.has(l.to), l.to).toBe(true);
    }
  });
  it("shows every particle kind and every interaction kind on the map", () => {
    const nodes: MapNode[] = SAMPLE.nodes.map((n) => ({ id: n.key, title: n.title, level: levelOf(n.kind), parent_id: n.parent, x: null, y: null, pinned: false }));
    const links: MapLink[] = SAMPLE.links.map((l) => ({ source: l.from, target: l.to, type: l.meaning, colour: "#888" }));
    const positions = layoutGraph(nodes);
    const at = (depth: 0 | 3) => buildScene({ nodes, links, positions, radii: new Map(), depth, expanded: new Set(), fields: null, kinds: null });
    const deep = at(3);
    expect(new Set(deep.nodes.map((n) => n.particle))).toEqual(new Set(["hadron", "quark", "lepton", "neutrino"]));
    expect(new Set(at(0).nodes.map((n) => n.particle))).toEqual(new Set(["field"]));
    const kinds = new Set([...deep.interactions, ...at(0).interactions].map((i) => i.kind));
    expect(kinds).toEqual(new Set(["strong", "em", "weak", "higgs"]));
  });
});

describe("loading and removing samples", () => {
  const types = ["mentions", "prerequisite_of", "derived_from", "uses", "example_of", "related"].map((name) => ({ id: `T-${name}`, name }));
  it("loads once", async () => {
    const s = fakeSupabase({ nodes: [], notes: [], links: [], files: [], link_types: types });
    const first = await loadSamples(s as never);
    expect(first.created).toBe(SAMPLE.nodes.length);
    expect((await loadSamples(s as never)).created).toBe(0);
    expect(s.db().nodes).toHaveLength(SAMPLE.nodes.length);
    expect(s.db().nodes.every((n) => n.is_sample === true)).toBe(true);
    expect(s.db().links).toHaveLength(SAMPLE.links.length);
    expect(s.db().links.every((l) => l.origin === "manual" && l.status === "approved")).toBe(true);
    expect(await hasSamples(s as never)).toBe(true);
  });
  it("removes only samples", async () => {
    const s = fakeSupabase({ nodes: [{ id: "mine", title: "Mine", level: "field", parent_id: null, is_sample: false }], notes: [], links: [], files: [], link_types: types });
    expect((await removeSamples(s as never)).removed).toBe(0);
    await loadSamples(s as never);
    expect((await removeSamples(s as never)).removed).toBe(SAMPLE.nodes.length);
    expect(s.db().nodes.map((n) => n.id)).toEqual(["mine"]);
  });
  it("refuses, touching nothing, while your own particles sit inside the samples", async () => {
    const s = fakeSupabase({ nodes: [], notes: [], links: [], files: [], link_types: types });
    await loadSamples(s as never);
    const spin = s.db().nodes.find((n) => n.title === "Spin")!;
    s.db().nodes.push({ id: "mine", title: "My quark", level: "concept", parent_id: spin.id, is_sample: false });
    const before = { nodes: s.db().nodes.length, notes: s.db().notes.length };
    await expect(removeSamples(s as never)).rejects.toThrow("Move your own particles out of the samples first: My quark");
    expect({ nodes: s.db().nodes.length, notes: s.db().notes.length }).toEqual(before);
  });
});
