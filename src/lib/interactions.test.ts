import { describe, expect, it } from "vitest";
import { fakeSupabase } from "../../test/fakes/supabase";
import { addInteraction, listInteractions, removeInteraction } from "./interactions";

const node = (id: string, title: string, level: string, parent_id: string | null) => ({ id, title, level, parent_id });
const nodes = [
  node("F", "Quantum", "field", null),
  node("G", "Algebra", "field", null),
  node("H", "Spin", "topic", "F"),
  node("A", "Pauli", "concept", "H"),
  node("B", "Bloch", "concept", "H"),
  node("L", "Planck", "concept", "F"),
  node("N", "h value", "detail", "L"),
];
const types = [
  { id: "M", name: "mentions" },
  { id: "R", name: "related" },
];
const link = (id: string, source_id: string, target_id: string, origin: string, extra: Record<string, unknown> = {}) => ({
  id, source_id, target_id, type_id: origin === "text" ? "M" : "R", status: "approved", origin, evidence: null, ...extra,
});

describe("listInteractions", () => {
  it("lists both directions with kind, origin and the words that made it", async () => {
    const s = fakeSupabase({
      nodes,
      link_types: types,
      links: [
        link("1", "A", "L", "text", { evidence: { text: "Planck's constant" } }),
        link("2", "B", "A", "manual"),
        link("3", "A", "N", "ai"),
        link("4", "A", "GONE", "manual"),
        link("5", "A", "B", "ai", { status: "suggested" }),
      ],
    });
    expect(await listInteractions(s as never, "A")).toEqual([
      { id: "2", other: { id: "B", title: "Bloch", kind: "quark" }, direction: "in", origin: "manual", kind: "strong", text: null },
      { id: "1", other: { id: "L", title: "Planck", kind: "lepton" }, direction: "out", origin: "text", kind: "em", text: "Planck's constant" },
      { id: "3", other: { id: "N", title: "h value", kind: "neutrino" }, direction: "out", origin: "ai", kind: "weak", text: null },
    ]);
  });
});

describe("addInteraction", () => {
  const fresh = (links: Record<string, unknown>[] = []) => fakeSupabase({ nodes, link_types: types, links });
  it("adds a hand-made interaction", async () => {
    const s = fresh();
    await addInteraction(s as never, { sourceId: "F", targetId: "G" });
    expect(s.db().links).toEqual([expect.objectContaining({ source_id: "F", target_id: "G", type_id: "R", status: "approved", origin: "manual" })]);
  });
  it("refuses a particle with itself", async () => {
    await expect(addInteraction(fresh() as never, { sourceId: "A", targetId: "A" })).rejects.toThrow("A particle can’t interact with itself");
  });
  it("refuses two that already interact, either way round", async () => {
    await expect(addInteraction(fresh([link("1", "B", "A", "text")]) as never, { sourceId: "A", targetId: "B" })).rejects.toThrow("These two already interact");
  });
  it("refuses a particle that is gone", async () => {
    await expect(addInteraction(fresh() as never, { sourceId: "A", targetId: "GONE" })).rejects.toThrow("That particle no longer exists");
  });
});

describe("removeInteraction", () => {
  it("removes a hand-made one", async () => {
    const s = fakeSupabase({ links: [link("1", "A", "B", "manual")] });
    await removeInteraction(s as never, "1");
    expect(s.db().links).toHaveLength(0);
  });
  it("leaves one that comes from the text", async () => {
    const s = fakeSupabase({ links: [link("1", "A", "B", "text")] });
    await expect(removeInteraction(s as never, "1")).rejects.toThrow("This one comes from the text — remove the link there");
    expect(s.db().links).toHaveLength(1);
  });
});
