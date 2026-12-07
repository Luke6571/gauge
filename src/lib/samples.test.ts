import { describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "../../test/fakes/supabase";

vi.mock("@/lib/storage", () => ({ deleteObject: async () => {} }));

import type { MapLink, MapNode } from "./map/collapse";
import { layoutGraph } from "./map/layout";
import { buildScene } from "./map/physics";
import { kindsUnder, levelOf } from "./particles";
import { extractLinks } from "./links";
import { highlightedIds, pageBlockIds } from "./note-blocks";
import { hasOldSamples, hasSamples, loadSamples, removeSamples, replaceOldSamples, SAMPLE, sampleLinks } from "./samples";
import { byOrder } from "./order";
import { STARTER } from "./starter";

describe.each([["sample universe", SAMPLE], ["starter notebook", STARTER]])("the %s", (_, set) => {
  const keys = new Map(set.nodes.map((n) => [n.key, n]));
  it("puts every particle where its kind is allowed", () => {
    for (const n of set.nodes) {
      const parent = n.parent ? keys.get(n.parent) : null;
      expect(parent, `${n.key}'s parent`).not.toBeUndefined();
      expect(kindsUnder(parent?.kind ?? null), `${n.key} under ${n.parent}`).toContain(n.kind);
    }
  });
  it("fits the database's limits", () => {
    for (const n of set.nodes) {
      expect((n.symbol ?? "").length, `${n.key} symbol`).toBeLessThanOrEqual(16);
      expect((n.description ?? "").length, `${n.key} description`).toBeLessThanOrEqual(500);
      if (n.colour) expect(n.colour).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });
  it("has unique titles and valid link ends", () => {
    expect(new Set(set.nodes.map((n) => n.title)).size).toBe(set.nodes.length);
    for (const l of sampleLinks(set)) {
      expect(keys.has(l.from), l.from).toBe(true);
      expect(keys.has(l.to), l.to).toBe(true);
    }
  });
  it("shows every particle kind and every interaction kind on the map", () => {
    const nodes: MapNode[] = set.nodes.map((n) => ({ id: n.key, title: n.title, level: levelOf(n.kind), parent_id: n.parent, x: null, y: null, pinned: false }));
    const links: MapLink[] = sampleLinks(set).map((l) => ({ source: l.from, target: l.to, type: "mentions", colour: "#888" }));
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
    expect(await hasSamples(s as never)).toBe(true);
  });
  it("makes every interaction from highlighted words", async () => {
    const s = fakeSupabase({ nodes: [], notes: [], links: [], files: [], link_types: types });
    await loadSamples(s as never);
    const db = s.db();
    const pairs = new Set(db.links.map((l) => `${l.source_id}>${l.target_id}`));
    expect(db.links.length).toBe(sampleLinks().length);
    expect(db.links.every((l) => l.origin === "text" && l.status === "approved")).toBe(true);
    for (const note of db.notes) {
      for (const l of extractLinks(note.content as unknown[])) expect(pairs.has(`${note.node_id}>${l.targetId}`)).toBe(true);
    }
    expect(await hasOldSamples(s as never)).toBe(false);
  });
  it("highlights every neutrino in its parent's text and puts every quark in its hadron's text", async () => {
    const s = fakeSupabase({ nodes: [], notes: [], links: [], files: [], link_types: types });
    await loadSamples(s as never);
    const db = s.db();
    const noteOf = (id: string) => (db.notes.find((n) => n.node_id === id)?.content ?? []) as unknown[];
    for (const nu of db.nodes.filter((n) => n.level === "detail")) {
      expect(highlightedIds(noteOf(nu.parent_id as string)).has(nu.id as string), `${nu.title} in its parent`).toBe(true);
    }
    for (const h of db.nodes.filter((n) => n.level === "topic")) {
      const quarks = db.nodes.filter((n) => n.parent_id === h.id && n.level === "concept").map((n) => n.id);
      expect(pageBlockIds(noteOf(h.id as string)), `${h.title}'s quarks`).toEqual(quarks);
    }
  });
  it("knows when old samples (with hand-made interactions) are loaded", async () => {
    const s = fakeSupabase({ nodes: [], notes: [], links: [], files: [], link_types: types });
    expect(await hasOldSamples(s as never)).toBe(false);
    await loadSamples(s as never);
    const [a, b] = s.db().nodes;
    s.db().links.push({ id: "old", source_id: a.id, target_id: b.id, origin: "manual", status: "approved" });
    expect(await hasOldSamples(s as never)).toBe(true);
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
  const oldWorld = async () => {
    const s = fakeSupabase({ nodes: [], notes: [], links: [], files: [], link_types: types });
    await loadSamples(s as never);
    const [a, b] = s.db().nodes;
    s.db().links.push({ id: "old", source_id: a.id, target_id: b.id, origin: "manual", status: "approved" });
    return { s, oldIds: s.db().nodes.map((n) => n.id) };
  };
  it("replaces old samples with the current ones", async () => {
    const { s, oldIds } = await oldWorld();
    expect(await replaceOldSamples(s as never)).toBe("replaced");
    expect(s.db().nodes).toHaveLength(SAMPLE.nodes.length);
    expect(s.db().nodes.some((n) => oldIds.includes(n.id))).toBe(false);
    expect(await hasOldSamples(s as never)).toBe(false);
  });
  it("keeps old samples while your own particle sits inside one", async () => {
    const { s } = await oldWorld();
    const spin = s.db().nodes.find((n) => n.title === "Spin")!;
    s.db().nodes.push({ id: "mine", title: "My quark", level: "concept", parent_id: spin.id, is_sample: false });
    const before = s.db().nodes.length;
    expect(await replaceOldSamples(s as never)).toBe("kept");
    expect(s.db().nodes).toHaveLength(before);
  });
  it("does nothing without old samples", async () => {
    const s = fakeSupabase({ nodes: [], notes: [], links: [], files: [], link_types: types });
    await loadSamples(s as never);
    expect(await replaceOldSamples(s as never)).toBe("none");
  });
});

describe("loading the starter notebook", () => {
  it("makes a note for every particle but fields, with paragraphs, quarks and highlighted neutrinos", async () => {
    const s = fakeSupabase({ nodes: [], notes: [], links: [], files: [], link_types: [{ id: "M", name: "mentions" }] });
    expect((await loadSamples(s as never, STARTER)).created).toBe(STARTER.nodes.length);
    const db = s.db();
    expect(db.notes).toHaveLength(db.nodes.filter((n) => n.level !== "field").length);
    expect(db.links).toHaveLength(sampleLinks(STARTER).length);
    const noteOf = (id: unknown) => db.notes.find((n) => n.node_id === id)!.content as { type: string; content?: { text?: string }[] }[];
    for (const nu of db.nodes.filter((n) => n.level === "detail")) expect(highlightedIds(noteOf(nu.parent_id)).has(nu.id as string), String(nu.title)).toBe(true);
    for (const h of db.nodes.filter((n) => n.level === "topic"))
      expect(pageBlockIds(noteOf(h.id))).toEqual(db.nodes.filter((n) => n.parent_id === h.id && n.level === "concept").map((n) => n.id));
    for (const n of db.notes) expect(JSON.stringify(n.content)).not.toContain("\\n");
    const listed = (parent: unknown) => (db.nodes as { title: string; parent_id: string | null; sort_order?: number }[]).filter((n) => n.parent_id === parent).sort(byOrder).map((n) => n.title);
    expect(listed(null)).toEqual(["Start here", "Learning well", "Cooking"]);
    expect(listed(db.nodes.find((n) => n.title === "The five building blocks")!.id)[0]).toBe("Field = a subject");
    expect((await removeSamples(s as never)).removed).toBe(STARTER.nodes.length);
  });
});
