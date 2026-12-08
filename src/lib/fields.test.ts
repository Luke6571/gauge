import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/storage", () => ({ deleteObject: async () => {} }));
import { fakeSupabase } from "../../test/fakes/supabase";
import { connectedFields, deleteLegacyFieldNote, fieldContents, legacyFieldNote, universe } from "./fields";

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

describe("fieldContents outline", () => {
  const s = fakeSupabase({
    nodes: [
      node("F", "Quantum", "field", null),
      node("H", "Spin", "topic", "F"),
      node("Q", "Pauli", "concept", "H"),
      node("n1", "sigma x", "detail", "Q"),
      node("n2", "spin half", "detail", "H"),
      node("L", "Planck", "concept", "F"),
      node("n3", "h value", "detail", "L"),
    ],
  });
  it("holds everything in the field, under whatever holds it: hadrons (quarks, then neutrinos), then leptons", async () => {
    const c = await fieldContents(s as never, "F");
    const leaf = (id: string, title: string, kind: string) => ({ id, title, kind, children: [] });
    expect(c.outline).toEqual([
      { id: "H", title: "Spin", kind: "hadron", children: [{ id: "Q", title: "Pauli", kind: "quark", children: [leaf("n1", "sigma x", "neutrino")] }, leaf("n2", "spin half", "neutrino")] },
      { id: "L", title: "Planck", kind: "lepton", children: [leaf("n3", "h value", "neutrino")] },
    ]);
  });
  it("counts a hadron's own neutrinos as neutrinos, not quarks", async () => {
    const c = await fieldContents(s as never, "F");
    expect(c.counts).toEqual({ hadrons: 1, quarks: 1, leptons: 1, neutrinos: 3 });
    expect(c.hadrons).toEqual([{ id: "H", title: "Spin", quarks: 1 }]);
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

describe("universe", () => {
  it("lists fields in order with what each holds", async () => {
    const s = fakeSupabase({
      nodes: [
        { ...node("G", "Zoology", "field", null), description: "Animals", colour: null, hidden: true },
        { ...node("F", "Quantum", "field", null, 1), description: null, colour: "#4FC3E0", hidden: false },
        node("H1", "Spin", "topic", "F"),
        node("Q1", "Pauli", "concept", "H1"),
        node("L1", "Planck", "concept", "F"),
        node("N1", "h", "detail", "L1"),
        node("L2", "Cats", "concept", "G"),
      ],
    });
    expect(await universe(s as never)).toEqual([
      { id: "F", title: "Quantum", description: null, colour: "#4FC3E0", hidden: false, counts: { hadrons: 1, quarks: 1, leptons: 1, neutrinos: 1 }, kids: [{ id: "H1", title: "Spin", kind: "hadron", old: false, quarks: [{ id: "Q1", title: "Pauli", old: false }] }, { id: "L1", title: "Planck", kind: "lepton", old: false, quarks: [] }].sort((a, b) => a.title.localeCompare(b.title)) },
      { id: "G", title: "Zoology", description: "Animals", colour: null, hidden: true, counts: { hadrons: 0, quarks: 0, leptons: 1, neutrinos: 0 }, kids: [{ id: "L2", title: "Cats", kind: "lepton", old: false, quarks: [] }] },
    ]);
  });
});

describe("deleteLegacyFieldNote", () => {
  it("takes the note's text links and pending suggestions with it, and nothing else", async () => {
    const s = fakeSupabase(
      {
        nodes: [node("F", "Quantum", "field", null), node("G", "Other", "field", null)],
        notes: [{ id: "n", node_id: "F", content: [{ type: "paragraph", content: [{ type: "text", text: "x" }] }] }],
        files: [],
        link_types: [{ id: "M", name: "mentions" }, { id: "R", name: "related" }],
        links: [
          { id: "text", source_id: "F", target_id: "G", type_id: "M", status: "approved", origin: "text" },
          { id: "idea", source_id: "F", target_id: "G", type_id: "R", status: "suggested" },
          { id: "hand", source_id: "F", target_id: "G", type_id: "R", status: "approved", origin: "manual" },
          { id: "in", source_id: "G", target_id: "F", type_id: "M", status: "approved" },
        ],
      },
      [],
      { note_referencing_file: () => null },
    );
    await deleteLegacyFieldNote(s as never, "F");
    expect(s.db().notes).toHaveLength(0);
    expect(s.db().links.map((l) => l.id).sort()).toEqual(["hand", "in"]);
  });
});

describe("connectedFields", () => {
  const nodes = [
    { id: "phys", title: "Physics", level: "field", parent_id: null, colour: null },
    { id: "maths", title: "Maths", level: "field", parent_id: null, colour: "#F0A43A" },
    { id: "chem", title: "Chemistry", level: "field", parent_id: null, colour: null },
    { id: "spin", title: "Spin", level: "topic", parent_id: "phys" },
    { id: "pauli", title: "Pauli", level: "concept", parent_id: "spin" },
    { id: "bloch", title: "Bloch", level: "concept", parent_id: "spin" },
    { id: "eig", title: "Eigen", level: "concept", parent_id: "maths" },
    { id: "bond", title: "Bond", level: "concept", parent_id: "chem" },
  ];
  const link = (source_id: string, target_id: string, status = "approved", origin = "text") => ({ id: `${source_id}-${target_id}-${origin}`, source_id, target_id, status, origin });
  it("counts interactions backed by words with each other field, most first, inside ones, suggestions and hand-made ignored", async () => {
    const s = fakeSupabase({
      nodes,
      links: [link("pauli", "eig"), link("maths", "phys"), link("bond", "bloch"), link("pauli", "bloch"), link("pauli", "bond", "suggested"), link("bloch", "bond", "approved", "manual")],
    });
    expect(await connectedFields(s as never, "phys")).toEqual([
      { id: "maths", title: "Maths", colour: "#F0A43A", count: 2 },
      { id: "chem", title: "Chemistry", colour: null, count: 1 },
    ]);
  });
});
