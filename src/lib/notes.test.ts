import { describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "../../test/fakes/supabase";

const h = vi.hoisted(() => ({ order: [] as string[] }));
vi.mock("@/lib/storage", () => ({
  deleteObject: async (bucket: string, key: string) => void h.order.push(`object:${bucket}:${key}`),
}));

import { createNote, deleteNote, getNotes, saveNote } from "./notes";

describe("notes", () => {
  it("creates, saves and lists notes for a node", async () => {
    const s = fakeSupabase();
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
    );
    await deleteNote(s as never, "n1");
    const objectDeletes = h.order.filter((x) => x.startsWith("object:"));
    expect(objectDeletes).toEqual(["object:r2:o/a.pdf", "object:b2:o/b.pdf"]);
    expect(h.order.indexOf("delete:notes")).toBeGreaterThan(h.order.lastIndexOf("object:b2:o/b.pdf"));
    expect(s.db().files).toHaveLength(0);
    expect(s.db().notes).toHaveLength(0);
  });
});
