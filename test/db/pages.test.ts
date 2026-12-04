import { describe, expect, it } from "vitest";
import { applyMigration, asUser, freshDb, OWNER_A } from "./setup";

async function seedTwoNotes() {
  const db = await freshDb({ upTo: "0001" });
  const node = (await db.query<{ id: string }>(`insert into nodes (title, level) values ('Physics','field') returning id`)).rows[0].id;
  const older = (
    await db.query<{ id: string }>(
      `insert into notes (node_id, content, plain_text, created_at) values ($1, '[{"id":"A"}]', 'alpha', now() - interval '1 day') returning id`,
      [node],
    )
  ).rows[0].id;
  const newer = (
    await db.query<{ id: string }>(`insert into notes (node_id, content, plain_text) values ($1, '[{"id":"B"}]', 'beta') returning id`, [node])
  ).rows[0].id;
  await db.query(`insert into files (note_id, bucket, key, size, mime, original_name) values ($1,'r2','k/1.pdf',1,'application/pdf','1.pdf')`, [newer]);
  await applyMigration(db, "0002");
  await asUser(db, OWNER_A);
  return { db, node, older, newer };
}

describe("migration 0002: one page per node", () => {
  it("merges multiple notes of one node into one, oldest first", async () => {
    const { db, node, older } = await seedTwoNotes();
    const r = await db.query<{ id: string; content: unknown; plain_text: string }>(`select id, content, plain_text from notes where node_id = $1`, [node]);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].id).toBe(older);
    expect(r.rows[0].content).toEqual([{ id: "A" }, { id: "B" }]);
    expect(r.rows[0].plain_text).toBe("alpha\nbeta");
  });
  it("re-points files of merged notes to the surviving note", async () => {
    const { db, older } = await seedTwoNotes();
    const r = await db.query<{ note_id: string }>(`select note_id from files`);
    expect(r.rows[0].note_id).toBe(older);
  });
  it("rejects a second note for the same node", async () => {
    const { db, node } = await seedTwoNotes();
    await expect(db.query(`insert into notes (node_id) values ($1)`, [node])).rejects.toThrow(/unique|duplicate/i);
  });
  it("adds a directed 'mentions' link type", async () => {
    const db = await freshDb();
    const r = await db.query<{ directed: boolean }>(`select directed from link_types where name = 'mentions'`);
    expect(r.rows).toEqual([{ directed: true }]);
  });
});
