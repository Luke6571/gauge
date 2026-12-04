import { describe, expect, it } from "vitest";
import { fakeSupabase } from "../../test/fakes/supabase";
import { fieldContents, legacyFieldNote } from "./fields";

const node = (id: string, title: string, level: string, parent_id: string | null, sort_order: number | null = null) => ({ id, title, level, parent_id, sort_order });

describe("fieldContents", () => {
  const s = fakeSupabase({
    nodes: [
      node("F", "Quantum", "field", null),
      node("H1", "Spin", "topic", "F"),
      node("H2", "Atoms", "topic", "F", 1),
      node("Q1", "Pauli", "concept", "H1"),
      node("Q2", "Bloch", "concept", "H1"),
      node("L1", "Planck", "concept", "F"),
      node("N1", "sigma x", "detail", "Q1"),
      node("N2", "h value", "detail", "L1"),
      node("G", "Other", "field", null),
      node("X", "Elsewhere", "topic", "G"),
    ],
  });
  it("lists hadrons (chosen order first) with their quark counts, and leptons", async () => {
    const c = await fieldContents(s as never, "F");
    expect(c.hadrons).toEqual([
      { id: "H2", title: "Atoms", quarks: 0 },
      { id: "H1", title: "Spin", quarks: 2 },
    ]);
    expect(c.leptons).toEqual([{ id: "L1", title: "Planck" }]);
  });
  it("counts each kind inside the field only", async () => {
    expect((await fieldContents(s as never, "F")).counts).toEqual({ hadrons: 2, quarks: 2, leptons: 1, neutrinos: 2 });
  });
});

describe("legacyFieldNote", () => {
  it("is null when the field has no note", async () => {
    expect(await legacyFieldNote(fakeSupabase({ notes: [], files: [] }) as never, "F")).toBeNull();
  });
  it("is null for an empty note", async () => {
    const s = fakeSupabase({ notes: [{ id: "n", node_id: "F", content: [] }], files: [] });
    expect(await legacyFieldNote(s as never, "F")).toBeNull();
  });
  it("is null for a note of blank paragraphs only", async () => {
    const s = fakeSupabase({ notes: [{ id: "n", node_id: "F", content: [{ type: "paragraph", content: [] }, { type: "paragraph" }] }], files: [] });
    expect(await legacyFieldNote(s as never, "F")).toBeNull();
  });
  it("lists blocks and files of a note with content", async () => {
    const s = fakeSupabase({
      notes: [{ id: "n", node_id: "F", content: [{ type: "paragraph", content: [{ type: "text", text: "a" }] }, { type: "heading", content: [{ type: "text", text: "b" }] }] }],
      files: [{ id: "f1", note_id: "n", original_name: "notes.pdf" }],
    });
    expect(await legacyFieldNote(s as never, "F")).toEqual({ noteId: "n", blocks: 2, files: [{ id: "f1", name: "notes.pdf" }] });
  });
  it("still lists a note that is empty but has files", async () => {
    const s = fakeSupabase({ notes: [{ id: "n", node_id: "F", content: [] }], files: [{ id: "f1", note_id: "n", original_name: "a.png" }] });
    expect(await legacyFieldNote(s as never, "F")).toMatchObject({ blocks: 0, files: [{ id: "f1", name: "a.png" }] });
  });
});
