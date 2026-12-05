import { describe, expect, it } from "vitest";
import { freshDb } from "./setup";

describe("migration 0008: a hadron can hold neutrinos", () => {
  it("lets a detail sit directly under a topic", async () => {
    const db = await freshDb();
    const f = (await db.query<{ id: string }>(`insert into nodes (title, level) values ('Physics','field') returning id`)).rows[0].id;
    const h = (await db.query<{ id: string }>(`insert into nodes (title, level, parent_id) values ('Spin','topic',$1) returning id`, [f])).rows[0].id;
    await expect(db.query(`insert into nodes (title, level, parent_id) values ('Up','detail',$1)`, [h])).resolves.toBeTruthy();
  });
  it("still refuses a detail directly under a field", async () => {
    const db = await freshDb();
    const f = (await db.query<{ id: string }>(`insert into nodes (title, level) values ('Physics','field') returning id`)).rows[0].id;
    await expect(db.query(`insert into nodes (title, level, parent_id) values ('Up','detail',$1)`, [f])).rejects.toThrow(/Invalid level/);
  });
});
