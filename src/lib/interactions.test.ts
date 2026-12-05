import { describe, expect, it } from "vitest";
import { fakeSupabase } from "../../test/fakes/supabase";
import { listInteractions } from "./interactions";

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
  it("lists only interactions backed by words, once per particle and direction", async () => {
    const s = fakeSupabase({
      nodes,
      link_types: types,
      links: [
        link("1", "A", "L", "text"),
        link("2", "A", "L", "ai"),
        link("3", "A", "N", "manual"),
        link("4", "B", "A", "ai"),
        link("5", "B", "A", "text"),
        link("6", "L", "A", "manual"),
      ],
    });
    expect((await listInteractions(s as never, "A")).map((i) => `${i.direction}:${i.other.id}:${i.origin}`)).toEqual(["in:B:text", "out:L:text"]);
  });
  it("lists both directions with kind, origin and the words that made it", async () => {
    const s = fakeSupabase({
      nodes,
      link_types: types,
      links: [
        link("1", "A", "L", "text", { evidence: { text: "Planck's constant", blockId: "b7" } }),
        link("2", "B", "A", "text"),
        link("3", "A", "N", "text"),
        link("4", "A", "GONE", "text"),
        link("5", "A", "B", "ai", { status: "suggested" }),
      ],
    });
    expect(await listInteractions(s as never, "A")).toEqual([
      { id: "2", other: { id: "B", title: "Bloch", kind: "quark" }, direction: "in", origin: "text", kind: "strong", text: null, blockId: null },
      { id: "1", other: { id: "L", title: "Planck", kind: "lepton" }, direction: "out", origin: "text", kind: "em", text: "Planck's constant", blockId: "b7" },
      { id: "3", other: { id: "N", title: "h value", kind: "neutrino" }, direction: "out", origin: "text", kind: "weak", text: null, blockId: null },
    ]);
  });
});
