import { describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "../../../test/fakes/supabase";

vi.mock("@/lib/storage", () => ({ deleteObject: vi.fn() }));
import { acceptLinkOnServer, acceptPage, listPending, markProcessed, rejectLink, rejectPage, suggestLinks, suggestPages } from "./suggest";

const para = (id: string, text: string) => ({ id, type: "paragraph", props: {}, content: [{ type: "text", text, styles: {} }], children: [] });
const OWNER = "owner-1";

function world(extra: Record<string, unknown[]> = {}) {
  return fakeSupabase(
    {
      link_types: [{ id: "M", name: "mentions" }],
      nodes: [
        { id: "S", title: "Stellar fusion", level: "concept", parent_id: "A" },
        { id: "T", title: "Quantum tunneling", level: "concept", parent_id: "Q" },
        { id: "Q", title: "Quantum mechanics", level: "topic", parent_id: "P" },
        { id: "P", title: "Physics", level: "field", parent_id: null },
        { id: "A", title: "Astro", level: "topic", parent_id: "P" },
      ],
      notes: [{ id: "nS", node_id: "S", content: [para("b1", "Protons fuse via quantum tunneling.")], plain_text: "Protons fuse via quantum tunneling." }],
      links: [],
      suggestions: [],
      files: [],
      ...extra,
    },
    [],
    { note_referencing_file: () => null },
  );
}

describe("suggestLinks", () => {
  it("stores a suggested link for a phrase that is in the page", async () => {
    const s = world();
    const r = await suggestLinks(s as never, OWNER, "S", [{ phrase: "quantum tunneling", blockId: "b1", targetId: "T", rationale: "Fusion needs tunneling" }]);
    expect(r).toEqual([{ phrase: "quantum tunneling", result: "added" }]);
    expect(s.db().links).toEqual([
      expect.objectContaining({ owner_id: OWNER, source_id: "S", target_id: "T", type_id: "M", status: "suggested", origin: "ai", rationale: "Fusion needs tunneling", evidence: { phrase: "quantum tunneling", blockId: "b1", targetBlockId: "" } }),
    ]);
  });
  it("refuses phrases that are not in the page, unknown pages and self-links", async () => {
    const s = world();
    const r = await suggestLinks(s as never, OWNER, "S", [
      { phrase: "Gamow peak", targetId: "T", rationale: "" },
      { phrase: "quantum tunneling", targetId: "NOPE", rationale: "" },
      { phrase: "Protons", targetId: "S", rationale: "" },
    ]);
    expect(r.map((x) => x.result)).toEqual(["phrase not in page", "unknown target page", "cannot link a page to itself"]);
    expect(s.db().links).toEqual([]);
  });
  it("never re-creates a link the user rejected (or already has)", async () => {
    const s = world({ links: [{ id: "L", source_id: "S", target_id: "T", type_id: "M", status: "rejected" }] });
    const r = await suggestLinks(s as never, OWNER, "S", [{ phrase: "quantum tunneling", targetId: "T", rationale: "" }]);
    expect(r[0].result).toBe("already suggested, approved or rejected");
    expect(s.db().links).toHaveLength(1);
  });
});

describe("suggestPages", () => {
  it("stores a new-page suggestion with the right level, skipping duplicates and bad parents", async () => {
    const s = world();
    const r = await suggestPages(s as never, OWNER, [
      { title: "Gamow peak", parentId: "S", rationale: "Key idea in your fusion notes" },
      { title: "quantum TUNNELING", parentId: "Q", rationale: "" },
      { title: "Lost", parentId: "GONE", rationale: "" },
      { title: "Too deep", parentId: null, rationale: "" },
    ]);
    expect(r.map((x) => x.result)).toEqual(["added", "a page with this title already exists there", "unknown parent page", "added"]);
    expect(s.db().suggestions[0]).toMatchObject({ owner_id: OWNER, kind: "new_page", status: "pending", payload: { title: "Gamow peak", parentId: "S", level: "detail", rationale: "Key idea in your fusion notes" } });
    expect(s.db().suggestions[1].payload).toMatchObject({ level: "field", parentId: null });
  });
});

describe("reviewing", () => {
  it("lists pending suggestions with titles and whether the phrase is still there", async () => {
    const s = world({
      links: [
        { id: "L1", source_id: "S", target_id: "T", type_id: "M", status: "suggested", rationale: "r", evidence: { phrase: "quantum tunneling", blockId: "b1", targetBlockId: "" } },
        { id: "L2", source_id: "S", target_id: "Q", type_id: "M", status: "suggested", rationale: "r", evidence: { phrase: "gone words", blockId: "b1", targetBlockId: "" } },
        { id: "L3", source_id: "S", target_id: "P", type_id: "M", status: "rejected", evidence: { phrase: "x" } },
      ],
      suggestions: [{ id: "G", kind: "new_page", status: "pending", payload: { title: "Gamow peak", parentId: "S", level: "detail", rationale: "r" } }],
    });
    const p = await listPending(s as never);
    expect(p.links.map((l) => [l.id, l.sourceTitle, l.targetTitle, l.stillThere])).toEqual([
      ["L1", "Stellar fusion", "Quantum tunneling", true],
      ["L2", "Stellar fusion", "Quantum mechanics", false],
    ]);
    expect(p.pages).toEqual([expect.objectContaining({ id: "G", title: "Gamow peak", parentTitle: "Stellar fusion", level: "detail" })]);
  });

  it("accepting a link puts it in the page text and approves it", async () => {
    const s = world({ links: [{ id: "L1", source_id: "S", target_id: "T", type_id: "M", status: "suggested", evidence: { phrase: "quantum tunneling", blockId: "b1", targetBlockId: "" } }] });
    await acceptLinkOnServer(s as never, "L1");
    const block = (s.db().notes[0].content as { content: { type: string }[] }[])[0];
    expect(block.content.map((c) => c.type)).toEqual(["text", "nodeLink", "text"]);
    expect(s.db().links[0].status).toBe("approved");
  });

  it("accepting a link whose phrase is gone fails clearly", async () => {
    const s = world({ links: [{ id: "L1", source_id: "S", target_id: "T", type_id: "M", status: "suggested", evidence: { phrase: "nope", blockId: "b1" } }] });
    await expect(acceptLinkOnServer(s as never, "L1")).rejects.toThrow(/no longer in the particle's text/);
  });

  it("rejecting keeps the row so it is never suggested again", async () => {
    const s = world({ links: [{ id: "L1", source_id: "S", target_id: "T", type_id: "M", status: "suggested" }], suggestions: [{ id: "G", kind: "new_page", status: "pending", payload: {} }] });
    await rejectLink(s as never, "L1");
    await rejectPage(s as never, "G");
    expect(s.db().links[0].status).toBe("rejected");
    expect(s.db().suggestions[0].status).toBe("rejected");
  });

  it("accepting a page creates it; a deleted parent fails clearly", async () => {
    const s = world({
      suggestions: [
        { id: "G", kind: "new_page", status: "pending", payload: { title: "Gamow peak", parentId: "S", level: "detail" } },
        { id: "H", kind: "new_page", status: "pending", payload: { title: "Orphan", parentId: "GONE", level: "detail" } },
      ],
    });
    const node = await acceptPage(s as never, "G");
    expect(node).toMatchObject({ title: "Gamow peak", parent_id: "S", level: "detail" });
    expect(s.db().suggestions[0].status).toBe("approved");
    await expect(acceptPage(s as never, "H")).rejects.toThrow(/parent particle was deleted/);
  });
});

describe("markProcessed", () => {
  it("stamps the pages Claude has looked at", async () => {
    const s = world();
    await markProcessed(s as never, ["S"]);
    expect(s.db().notes[0].ai_processed_at).toEqual(expect.any(String));
  });
});

describe("final-review fixes", () => {
  it("accepting a link or page twice fails instead of wrapping the phrase again or making a second page", async () => {
    const s = world({
      links: [{ id: "L1", source_id: "S", target_id: "T", type_id: "M", status: "suggested", evidence: { phrase: "quantum tunneling", blockId: "b1", targetBlockId: "" } }],
      suggestions: [{ id: "G", kind: "new_page", status: "pending", payload: { title: "Gamow peak", parentId: "S", level: "detail" } }],
    });
    await acceptLinkOnServer(s as never, "L1");
    await expect(acceptLinkOnServer(s as never, "L1")).rejects.toThrow(/already/);
    await acceptPage(s as never, "G");
    await expect(acceptPage(s as never, "G")).rejects.toThrow(/already/);
    expect(s.db().nodes.filter((n) => n.title === "Gamow peak")).toHaveLength(1);
  });

  it("never re-suggests a page the user rejected or that is already waiting", async () => {
    const s = world({
      suggestions: [
        { id: "G", kind: "new_page", status: "rejected", payload: { title: "Gamow peak", parentId: "S", level: "detail" } },
        { id: "H", kind: "new_page", status: "pending", payload: { title: "Coulomb barrier", parentId: "S", level: "detail" } },
      ],
    });
    const r = await suggestPages(s as never, OWNER, [
      { title: "gamow PEAK", parentId: "S", rationale: "x" },
      { title: "Coulomb barrier", parentId: "S", rationale: "x" },
      { title: "Gamow peak", parentId: "T", rationale: "different parent is fine" },
    ]);
    expect(r.map((x) => x.result)).toEqual(["already suggested, accepted or rejected", "already suggested, accepted or rejected", "added"]);
    expect(s.db().suggestions).toHaveLength(3);
  });
});
