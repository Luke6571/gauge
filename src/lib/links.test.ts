import { describe, expect, it } from "vitest";
import { fakeSupabase } from "../../test/fakes/supabase";
import { existingTargets, extractLinks, syncTextLinks } from "./links";

const link = (targetId: string, text: string, targetBlockId = "") => ({
  type: "nodeLink",
  props: { targetId, targetBlockId, label: text },
  content: [{ type: "text", text, styles: {} }],
});

const doc = [
  { id: "b1", type: "paragraph", content: [{ type: "text", text: "via " }, link("T1", "quantum tunneling", "h9")], children: [] },
  {
    id: "b2",
    type: "bulletListItem",
    content: [{ type: "text", text: "see " }, { type: "link", href: "https://x", content: [{ type: "text", text: "web" }] }],
    children: [{ id: "b3", type: "paragraph", content: [link("T2", "partition function")], children: [] }],
  },
  {
    id: "b4",
    type: "table",
    content: { type: "tableContent", rows: [{ cells: [[link("T3", "Boltzmann")], { type: "tableCell", content: [link("T1", "again")] }] }] },
    children: [],
  },
];

describe("extractLinks", () => {
  it("finds links in paragraphs, nested children and table cells", () => {
    expect(extractLinks(doc)).toEqual([
      { targetId: "T1", targetBlockId: "h9", text: "quantum tunneling", blockId: "b1" },
      { targetId: "T2", targetBlockId: "", text: "partition function", blockId: "b3" },
      { targetId: "T3", targetBlockId: "", text: "Boltzmann", blockId: "b4" },
    ]);
  });
  it("keeps only the first occurrence per target", () => {
    expect(extractLinks(doc).filter((l) => l.targetId === "T1")).toHaveLength(1);
  });
  it("ignores ordinary web links and plain text", () => {
    expect(extractLinks([doc[1]]).map((l) => l.targetId)).toEqual(["T2"]);
  });
});

function db(links: Record<string, unknown>[], nodes = ["S", "T1", "T2", "T3", "T4", "T5"]) {
  return fakeSupabase({ link_types: [{ id: "M", name: "mentions" }, { id: "R", name: "related" }], links, nodes: nodes.map((id) => ({ id })) });
}
const L = (targetId: string, status: string, origin = status === "suggested" || status === "rejected" ? "ai" : "text") => ({
  id: `l-${targetId}`, source_id: "S", target_id: targetId, type_id: "M", status, origin,
});
const ex = (targetId: string) => ({ targetId, targetBlockId: "", text: targetId.toLowerCase(), blockId: "b" });

describe("syncTextLinks", () => {
  it("inserts new, deletes removed approved, and leaves suggested alone", async () => {
    const s = db([L("T1", "approved"), L("T2", "approved"), L("T3", "suggested")]);
    await syncTextLinks(s as never, "S", [ex("T1"), ex("T4")]);
    const rows = s.db().links.map((r) => `${r.target_id}:${r.status}`).sort();
    expect(rows).toEqual(["T1:approved", "T3:suggested", "T4:approved"]);
  });
  it("promotes a suggested or rejected row when the user links that target by hand", async () => {
    const s = db([L("T3", "suggested"), L("T5", "rejected")]);
    await syncTextLinks(s as never, "S", [ex("T3"), ex("T5")]);
    expect(s.db().links.map((r) => r.status)).toEqual(["approved", "approved"]);
  });
  it("marks what it writes as coming from the text", async () => {
    const s = db([L("T3", "suggested")]);
    await syncTextLinks(s as never, "S", [ex("T1"), ex("T3")]);
    expect(s.db().links.map((r) => `${r.target_id}:${r.origin}`).sort()).toEqual(["T1:text", "T3:text"]);
  });
  it("never deletes a hand-made or AI interaction, even when the text no longer links it", async () => {
    const s = db([L("T1", "approved", "manual"), L("T2", "approved", "ai"), L("T3", "approved", "text")]);
    await syncTextLinks(s as never, "S", []);
    expect(s.db().links.map((r) => r.target_id).sort()).toEqual(["T1", "T2"]);
  });
  it("writes a text row even when a hand-made interaction already joins the two, either way round", async () => {
    const s = db([
      { id: "h1", source_id: "S", target_id: "T1", type_id: "R", status: "approved", origin: "manual" },
      { id: "h2", source_id: "T2", target_id: "S", type_id: "R", status: "approved", origin: "manual" },
    ]);
    await syncTextLinks(s as never, "S", [ex("T1"), ex("T2"), ex("T3")]);
    expect(s.db().links.map((r) => `${r.source_id}>${r.target_id}:${r.origin}`).sort()).toEqual(["S>T1:manual", "S>T1:text", "S>T2:text", "S>T3:text", "T2>S:manual"]);
  });
  it("stores the phrase as evidence", async () => {
    const s = db([]);
    await syncTextLinks(s as never, "S", [{ targetId: "T1", targetBlockId: "h1", text: "tunneling", blockId: "b7" }]);
    expect(s.db().links[0]).toMatchObject({ source_id: "S", target_id: "T1", type_id: "M", status: "approved", evidence: { text: "tunneling", blockId: "b7", targetBlockId: "h1" } });
  });
  it("skips links whose target page was deleted instead of failing the save", async () => {
    const s = db([], ["S", "T1"]);
    await syncTextLinks(s as never, "S", [ex("T1"), ex("GONE")]);
    expect(s.db().links.map((r) => r.target_id)).toEqual(["T1"]);
  });
  it("skips self-links", async () => {
    const s = db([]);
    await syncTextLinks(s as never, "S", [ex("S")]);
    expect(s.db().links).toHaveLength(0);
  });
});

describe("existingTargets", () => {
  it("returns targets that still exist, with their level (neutrinos open in a peek)", async () => {
    const s = fakeSupabase({ nodes: [{ id: "T1", level: "concept", title: "One", parent_id: null }, { id: "T3", level: "detail", title: "Three", parent_id: null }] });
    const got = await existingTargets(s as never, doc);
    expect(Object.keys(got).sort()).toEqual(["T1", "T3"]);
    expect(got.T1.level).toBe("concept");
    expect(got.T3.level).toBe("detail");
  });
  it("gives each target its kind, title, symbol and path, field first", async () => {
    const s = fakeSupabase({
      nodes: [
        { id: "F", level: "field", title: "Algebra", parent_id: null, symbol: null },
        { id: "H", level: "topic", title: "Matrices", parent_id: "F", symbol: null },
        { id: "Q", level: "concept", title: "Eigenvalues", parent_id: "H", symbol: "\\lambda" },
        { id: "N", level: "detail", title: "2x2 case", parent_id: "Q", symbol: null },
        { id: "L", level: "concept", title: "Trace", parent_id: "F", symbol: null },
      ],
    });
    const content = [{ id: "b", type: "paragraph", content: [link("N", "two"), link("Q", "eig"), link("L", "tr")], children: [] }];
    const got = await existingTargets(s as never, content);
    expect(got.N).toEqual({ level: "detail", kind: "neutrino", title: "2x2 case", symbol: null, path: ["Algebra", "Matrices", "Eigenvalues"] });
    expect(got.Q).toEqual({ level: "concept", kind: "quark", title: "Eigenvalues", symbol: "\\lambda", path: ["Algebra", "Matrices"] });
    expect(got.L).toMatchObject({ kind: "lepton", path: ["Algebra"] });
  });
});
