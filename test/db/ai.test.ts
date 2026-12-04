import { describe, expect, it } from "vitest";
import { freshDb } from "./setup";

describe("0004: AI bookkeeping", () => {
  it("notes record when Claude last went through them", async () => {
    const db = await freshDb();
    const node = (await db.query<{ id: string }>(`with f as (insert into nodes (title, level) values ('Field for P','field') returning id) insert into nodes (title, level, parent_id) select 'P', 'topic', id from f returning id`)).rows[0].id;
    await db.query(`insert into notes (node_id, content) values ($1, '[]')`, [node]);
    const r = await db.query<{ ai_processed_at: string | null }>(`select ai_processed_at from notes`);
    expect(r.rows[0].ai_processed_at).toBeNull();
  });
});
