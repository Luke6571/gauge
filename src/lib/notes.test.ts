import { describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "../../test/fakes/supabase";

const h = vi.hoisted(() => ({ order: [] as string[] }));
vi.mock("@/lib/storage", () => ({
  deleteObject: async (bucket: string, key: string) => void h.order.push(`object:${bucket}:${key}`),
}));

import { createNote, deleteNote, getNotes, getPage, PAGE_CHANGED, saveNote, searchLinkTargets, writeNote } from "./notes";
import { highlightLine } from "./note-blocks";

describe("notes", () => {
  it("never makes a note for a field", async () => {
    const s = fakeSupabase({ nodes: [{ id: "F", level: "field" }], notes: [] });
    await expect(getPage(s as never, "F")).rejects.toThrow("Fields hold particles, not notes");
    expect(s.db().notes).toHaveLength(0);
  });
  it("creates, saves and lists notes for a node", async () => {
    const s = fakeSupabase({ link_types: [{ id: "M", name: "mentions" }] });
    const note = await createNote(s as never, "c");
    await saveNote(s as never, note.id, [{ type: "paragraph" }] as never, "hello");
    const notes = await getNotes(s as never, "c");
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ plain_text: "hello", content: [{ type: "paragraph" }] });
  });
  it("deletes both attachments' objects before deleting the note row", async () => {
    h.order.length = 0;
    const s = fakeSupabase(
      {
        notes: [{ id: "n1", node_id: "c" }],
        files: [
          { id: "a", note_id: "n1", bucket: "r2", key: "o/a.pdf" },
          { id: "b", note_id: "n1", bucket: "b2", key: "o/b.pdf" },
        ],
      },
      h.order,
      { note_referencing_file: () => null },
    );
    await deleteNote(s as never, "n1");
    const objectDeletes = h.order.filter((x) => x.startsWith("object:"));
    expect(objectDeletes).toEqual(["object:r2:o/a.pdf", "object:b2:o/b.pdf"]);
    expect(h.order.indexOf("delete:notes")).toBeGreaterThan(h.order.lastIndexOf("object:b2:o/b.pdf"));
    expect(s.db().files).toHaveLength(0);
    expect(s.db().notes).toHaveLength(0);
  });
  it("on save, purges attached files the note no longer references (after a grace period)", async () => {
    h.order.length = 0;
    const A = "0b6c7a1e-1111-4222-8333-44445555aaaa";
    const B = "0b6c7a1e-1111-4222-8333-44445555bbbb";
    const C = "0b6c7a1e-1111-4222-8333-44445555cccc";
    const old = new Date(Date.now() - 10 * 60_000).toISOString();
    const s = fakeSupabase(
      {
        link_types: [{ id: "M", name: "mentions" }],
        notes: [{ id: "n1", node_id: "c" }],
        files: [
          { id: A, note_id: "n1", bucket: "r2", key: "o/a.png", created_at: old }, // still in the note → keep
          { id: B, note_id: "n1", bucket: "supabase", key: "o/b.png", created_at: old }, // removed from note → purge
          { id: C, note_id: "n1", bucket: "supabase", key: "o/c.png", created_at: new Date().toISOString() }, // just uploaded → keep
        ],
      },
      h.order,
      { note_referencing_file: () => null },
    );
    const content = [{ type: "image", props: { url: `/api/files/${A}` } }];
    await saveNote(s as never, "n1", content, "");
    expect(h.order.filter((x) => x.startsWith("object:"))).toEqual(["object:supabase:o/b.png"]);
    expect(s.db().files.map((f) => f.id).sort()).toEqual([A, C].sort());
  });
});

describe("pages", () => {
  it("getPage creates the page when missing and returns the same one afterwards", async () => {
    const s = fakeSupabase({ notes: [] });
    const a = await getPage(s as never, "c");
    const b = await getPage(s as never, "c");
    expect(a.id).toBe(b.id);
    expect(s.db().notes).toHaveLength(1);
  });

  it("saveNote syncs the page's in-text links", async () => {
    const s = fakeSupabase({ notes: [{ id: "n1", node_id: "S" }], files: [], link_types: [{ id: "M", name: "mentions" }], links: [], nodes: [{ id: "S" }, { id: "T" }] });
    const content = [{ id: "b1", type: "paragraph", content: [{ type: "nodeLink", props: { targetId: "T", targetBlockId: "" }, content: [{ type: "text", text: "tunneling" }] }] }];
    await saveNote(s as never, "n1", content, "tunneling");
    expect(s.db().links).toEqual([expect.objectContaining({ source_id: "S", target_id: "T", status: "approved" })]);
  });


  it("searchLinkTargets returns matching pages and headings, excluding the current page", async () => {
    const s = fakeSupabase(
      {
        nodes: [
          { id: "T", title: "Quantum Tunneling", level: "concept" },
          { id: "S", title: "Stellar tunneling notes", level: "concept" },
          { id: "H", title: "Hydrogen atom", level: "concept" },
        ],
      },
      [],
      { search_headings: ({ q }) => (q === "tunnel" ? [{ node_id: "T", block_id: "h1", heading: "Tunneling in stellar cores" }] : []) },
    );
    const r = await searchLinkTargets(s as never, "tunnel", "S");
    expect(r.map((t) => `${t.nodeTitle}|${t.heading}`)).toEqual(["Quantum Tunneling|", "Quantum Tunneling|Tunneling in stellar cores"]);
  });
});

describe("files shared between pages", () => {
  it("keeps a removed image another page still shows, and re-attaches it to that page", async () => {
    h.order.length = 0;
    const A = "0b6c7a1e-1111-4222-8333-44445555aaaa";
    const old = new Date(Date.now() - 10 * 60_000).toISOString();
    const s = fakeSupabase(
      {
        link_types: [{ id: "M", name: "mentions" }],
        notes: [{ id: "n1", node_id: "c" }, { id: "n2", node_id: "d" }],
        files: [{ id: A, note_id: "n1", bucket: "r2", key: "o/a.png", created_at: old }],
        nodes: [],
      },
      h.order,
      { note_referencing_file: ({ file_id, exclude_note }) => (file_id === A && exclude_note === "n1" ? "n2" : null) },
    );
    await saveNote(s as never, "n1", [], "");
    expect(h.order.filter((x) => x.startsWith("object:"))).toEqual([]);
    expect(s.db().files[0].note_id).toBe("n2");
  });

  it("deleting a page keeps files that another page shows", async () => {
    h.order.length = 0;
    const s = fakeSupabase(
      { notes: [{ id: "n1", node_id: "c" }], files: [{ id: "f1", note_id: "n1", bucket: "r2", key: "o/a.pdf" }] },
      h.order,
      { note_referencing_file: () => "n9" },
    );
    await deleteNote(s as never, "n1");
    expect(h.order.filter((x) => x.startsWith("object:"))).toEqual([]);
    expect(s.db().files).toEqual([expect.objectContaining({ id: "f1", note_id: "n9" })]);
  });
});

describe("saving a page that changed elsewhere", () => {
  const world = () =>
    fakeSupabase({ notes: [{ id: "n1", node_id: "S", content: [], updated_at: "2026-12-05T10:00:00.000+00:00" }], files: [], link_types: [{ id: "M", name: "mentions" }], links: [], nodes: [{ id: "S" }] });

  it("saves when the page is still as the editor loaded it, and returns the new version stamp", async () => {
    const s = world();
    const r = await saveNote(s as never, "n1", [{ type: "paragraph" }], "a", "2026-12-05T10:00:00.000+00:00");
    expect(s.db().notes[0].plain_text).toBe("a");
    expect(r.updatedAt).toBe(s.db().notes[0].updated_at);
    expect(r.updatedAt).not.toBe("2026-12-05T10:00:00.000+00:00");
  });

  it("refuses to overwrite a page saved since (e.g. a link accepted on Review)", async () => {
    const s = world();
    await expect(saveNote(s as never, "n1", [{ type: "paragraph" }], "stale", "2026-12-05T09:00:00.000+00:00")).rejects.toThrow(PAGE_CHANGED);
    expect(s.db().notes[0].plain_text).toBeUndefined();
  });
});

describe("opening a particle twice at once", () => {
  it("both requests get the same, single note", async () => {
    const s = fakeSupabase({ nodes: [{ id: "q", level: "concept" }], notes: [] });
    const [a, b] = await Promise.all([getPage(s as never, "q"), getPage(s as never, "q")]);
    expect(a.id).toBe(b.id);
    expect(s.db().notes).toHaveLength(1);
  });
});

describe("writeNote", () => {
  it("replaces a particle's note, its plain text, and the interactions its words make", async () => {
    const s = fakeSupabase({
      nodes: [{ id: "q", level: "concept" }, { id: "x", level: "concept" }],
      notes: [{ id: "n", node_id: "q", content: [], plain_text: "" }],
      links: [],
      link_types: [{ id: "M", name: "mentions" }],
    });
    await writeNote(s as never, "q", [highlightLine("See also: ", { id: "x", title: "Born rule" })]);
    expect(s.db().notes[0]).toMatchObject({ plain_text: "See also: Born rule" });
    expect(s.db().links).toEqual([expect.objectContaining({ source_id: "q", target_id: "x", origin: "text", status: "approved" })]);
  });
});

describe("Interact's search", () => {
  it("never offers a field", async () => {
    const s = fakeSupabase({ nodes: [{ id: "F", title: "Spin physics", level: "field" }, { id: "Q", title: "Spin", level: "concept" }] }, [], { search_headings: () => [] });
    const r = await searchLinkTargets(s as never, "spin");
    expect(r.map((t) => t.nodeId)).toEqual(["Q"]);
  });
});
