import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/storage", () => ({ deleteObject: async () => {} }));
import { fakeSupabase } from "../../test/fakes/supabase";
import { highlightedIds, highlightLine } from "./note-blocks";
import { attachWordlessNeutrinos, backfillTextLinks, deleteHandMade, neutrinosNeedingLines, tidyState, turnIntoWords, unlinkFieldWords } from "./tidy";

const toField = { type: "paragraph", props: {}, content: [{ type: "text", text: "in " }, { type: "nodeLink", props: { targetId: "maths" }, content: [{ type: "text", text: "maths" }] }], children: [] };

const world = () =>
  fakeSupabase({
    link_types: [{ id: "M", name: "mentions" }, { id: "R", name: "related" }],
    nodes: [
      { id: "phys", title: "Physics", level: "field", parent_id: null },
      { id: "maths", title: "Maths", level: "field", parent_id: null },
      { id: "spin", title: "Spin", level: "topic", parent_id: "phys" },
      { id: "pauli", title: "Pauli", level: "concept", parent_id: "spin" },
      { id: "born", title: "Born rule", level: "concept", parent_id: "phys" },
      { id: "up", title: "Spin up", level: "detail", parent_id: "pauli" },
      { id: "s1", title: "Sample", level: "concept", parent_id: "phys", is_sample: true },
    ],
    notes: [
      { id: "np", node_id: "pauli", content: [toField], plain_text: "in maths" },
      { id: "nb", node_id: "born", content: [], plain_text: "" },
    ],
    links: [
      { id: "m1", source_id: "pauli", target_id: "born", type_id: "R", status: "approved", origin: "manual" },
      { id: "a1", source_id: "born", target_id: "spin", type_id: "R", status: "approved", origin: "ai" },
      { id: "f1", source_id: "phys", target_id: "maths", type_id: "R", status: "approved", origin: "manual" },
      { id: "t1", source_id: "pauli", target_id: "maths", type_id: "M", status: "approved", origin: "text" },
      { id: "x1", source_id: "s1", target_id: "born", type_id: "R", status: "approved", origin: "manual" },
    ],
  });
const note = (s: ReturnType<typeof world>, nodeId: string) => s.db().notes.find((n) => n.node_id === nodeId)!.content as unknown[];

describe("tidyState", () => {
  it("finds interactions with no words, words pointing at fields, and neutrinos with no words", async () => {
    const t = await tidyState(world() as never);
    expect(t.handMade.map((h) => [h.id, h.source.title, h.target.title, h.fieldSource])).toEqual([
      ["a1", "Born rule", "Spin", false],
      ["m1", "Pauli", "Born rule", false],
      ["f1", "Physics", "Maths", true],
    ]);
    expect(t.fieldWords).toEqual([{ sourceId: "pauli", sourceTitle: "Pauli", fieldTitle: "Maths" }]);
    expect(t.wordlessNeutrinos).toBe(1);
  });
});

describe("turnIntoWords", () => {
  it("puts the other particle's name in the source note and keeps the interaction, now from words", async () => {
    const s = world();
    await turnIntoWords(s as never, ["m1"]);
    expect(highlightedIds(note(s, "pauli")).has("born")).toBe(true);
    const rows = s.db().links.filter((l) => l.source_id === "pauli" && l.target_id === "born");
    expect(rows).toEqual([expect.objectContaining({ origin: "text", status: "approved" })]);
  });
  it("won't put words in a field", async () => {
    await expect(turnIntoWords(world() as never, ["f1"])).rejects.toThrow("Fields have no text");
  });
});

describe("deleteHandMade", () => {
  it("deletes only the rows asked for, and never a row from words", async () => {
    const s = world();
    await deleteHandMade(s as never, ["f1", "t1"]);
    expect(s.db().links.map((l) => l.id).sort()).toEqual(["a1", "m1", "t1", "x1"]);
  });
});

describe("unlinkFieldWords", () => {
  it("keeps the words as plain text and drops the interaction", async () => {
    const s = world();
    await unlinkFieldWords(s as never);
    expect(highlightedIds(note(s, "pauli")).size).toBe(0);
    expect(JSON.stringify(note(s, "pauli"))).toContain("maths");
    expect(s.db().links.find((l) => l.id === "t1")).toBeUndefined();
  });
});

describe("attachWordlessNeutrinos", () => {
  it("adds a line to the parent once, however often it runs", async () => {
    const s = world();
    await attachWordlessNeutrinos(s as never);
    await attachWordlessNeutrinos(s as never);
    const lines = note(s, "pauli").filter((b) => JSON.stringify(b).includes('"targetId":"up"'));
    expect(lines).toHaveLength(1);
    expect((await tidyState(s as never)).wordlessNeutrinos).toBe(0);
  });
  it("leaves alone a neutrino whose words are in a sibling neutrino's note", async () => {
    const s = world();
    const db = s.db();
    db.nodes.push({ id: "down", title: "Spin down", level: "detail", parent_id: "pauli" });
    const fromUp = { type: "paragraph", props: {}, content: [{ type: "nodeLink", props: { targetId: "down" }, content: [{ type: "text", text: "down" }] }], children: [] };
    db.notes.push({ id: "nu", node_id: "up", content: [fromUp], plain_text: "down" });
    expect((await tidyState(s as never)).wordlessNeutrinos).toBe(1); // only "up"
    await attachWordlessNeutrinos(s as never);
    expect(note(s, "pauli").filter((b) => JSON.stringify(b).includes('"targetId":"down"'))).toHaveLength(0);
  });
  it("uses the same line shape as everywhere else", () => {
    expect(highlightLine("", { id: "up", title: "Spin up" })).toMatchObject({ type: "paragraph" });
  });
});

describe("neutrinosNeedingLines", () => {
  it("leaves out neutrinos highlighted in a sibling neutrino's note", async () => {
    const s = world();
    const fromUp = { type: "paragraph", props: {}, content: [{ type: "nodeLink", props: { targetId: "down" }, content: [{ type: "text", text: "down" }] }], children: [] };
    s.db().notes.push({ id: "nu", node_id: "up", content: [fromUp], plain_text: "down" });
    const list = [{ id: "up", title: "Spin up" }, { id: "down", title: "Spin down" }];
    expect(await neutrinosNeedingLines(s as never, list)).toEqual([{ id: "up", title: "Spin up" }]);
  });
});

describe("backfillTextLinks", () => {
  const pair = (targetId: string) => ({ type: "paragraph", props: {}, content: [{ type: "nodeLink", props: { targetId }, content: [{ type: "text", text: targetId }] }], children: [] });
  const s = () =>
    fakeSupabase({
      link_types: [{ id: "M", name: "mentions" }, { id: "R", name: "related" }],
      nodes: [{ id: "a" }, { id: "b" }, { id: "c" }],
      notes: [{ id: "na", node_id: "a", content: [pair("b")] }],
      links: [
        { id: "m1", source_id: "a", target_id: "b", type_id: "R", status: "approved", origin: "manual" },
        { id: "m2", source_id: "a", target_id: "c", type_id: "R", status: "approved", origin: "manual" },
        { id: "m3", source_id: "b", target_id: "a", type_id: "R", status: "approved", origin: "ai" },
      ],
    });
  it("adds a text row for a hand-made interaction whose source note highlights the target, once", async () => {
    const db = s();
    expect(await backfillTextLinks(db as never)).toEqual({ added: 1 });
    expect(db.db().links.filter((l) => l.origin === "text").map((l) => `${l.source_id}>${l.target_id}:${l.type_id}`)).toEqual(["a>b:M"]);
    expect(await backfillTextLinks(db as never)).toEqual({ added: 0 });
  });
});

describe("backfillTextLinks the other way round", () => {
  it("adds the text row when the words run against the hand-made link", async () => {
    const pair = (targetId: string) => ({ type: "paragraph", props: {}, content: [{ type: "nodeLink", props: { targetId }, content: [{ type: "text", text: targetId }] }], children: [] });
    const db = fakeSupabase({
      link_types: [{ id: "M", name: "mentions" }, { id: "R", name: "related" }],
      nodes: [{ id: "a" }, { id: "b" }],
      notes: [{ id: "na", node_id: "a", content: [pair("b")] }],
      links: [{ id: "m1", source_id: "b", target_id: "a", type_id: "R", status: "approved", origin: "manual" }],
    });
    expect(await backfillTextLinks(db as never)).toEqual({ added: 1 });
    expect(db.db().links.filter((l) => l.origin === "text").map((l) => `${l.source_id}>${l.target_id}`)).toEqual(["a>b"]);
  });
});

describe("tidyState backfills", () => {
  it("adds missing text rows as it looks", async () => {
    const db = world();
    db.db().notes.find((n) => n.id === "nb")!.content = [{ type: "paragraph", props: {}, content: [{ type: "nodeLink", props: { targetId: "pauli" }, content: [{ type: "text", text: "pauli" }] }], children: [] }];
    await tidyState(db as never);
    expect(db.db().links.some((l) => l.source_id === "born" && l.target_id === "pauli" && l.origin === "text")).toBe(true);
  });
});

describe("tidyState with words", () => {
  it("does not list a hand-made interaction whose words exist", async () => {
    const db = world();
    db.db().notes.push({ id: "nq", node_id: "born", content: [{ type: "paragraph", props: {}, content: [{ type: "nodeLink", props: { targetId: "spin" }, content: [{ type: "text", text: "spin" }] }], children: [] }] });
    db.db().notes.splice(db.db().notes.findIndex((n) => n.id === "nb"), 1);
    db.db().links.push({ id: "m9", source_id: "born", target_id: "spin", type_id: "R", status: "approved", origin: "manual" });
    expect((await tidyState(db as never)).handMade.map((h) => h.id)).not.toContain("m9");
  });
});
