import { beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asUser, freshDb, OWNER_B } from "./setup";

let db: PGlite;

async function node(title: string, level: string, parentId: string | null = null): Promise<string> {
  const r = await db.query<{ id: string }>(
    `insert into nodes (title, level, parent_id) values ($1, $2, $3) returning id`,
    [title, level, parentId],
  );
  return r.rows[0].id;
}

beforeEach(async () => {
  db = await freshDb();
});

describe("node hierarchy", () => {
  it("rejects a field with a parent", async () => {
    const f = await node("Physics", "field");
    await expect(node("Chemistry", "field", f)).rejects.toThrow(/field/i);
  });
  it("accepts a concept directly under a field (a lepton)", async () => {
    const f = await node("Physics", "field");
    await expect(node("Planck constant", "concept", f)).resolves.toBeTruthy();
  });
  it("still rejects a detail directly under a field", async () => {
    const f = await node("Physics", "field");
    await expect(node("WKB", "detail", f)).rejects.toThrow(/level/i);
  });
  it("still rejects a topic under a topic", async () => {
    const f = await node("Physics", "field");
    const t = await node("Quantum Mechanics", "topic", f);
    await expect(node("Spin", "topic", t)).rejects.toThrow(/level/i);
  });
  it("accepts a topic under a field", async () => {
    const f = await node("Physics", "field");
    await expect(node("Quantum Mechanics", "topic", f)).resolves.toBeTruthy();
  });
  it("rejects deleting a node that has children", async () => {
    const f = await node("Physics", "field");
    await node("Quantum Mechanics", "topic", f);
    await expect(db.query(`delete from nodes where id = $1`, [f])).rejects.toThrow();
  });
  it("cascades a node's notes when it is deleted", async () => {
    const f = await node("Physics", "field");
    await db.query(`insert into notes (node_id) values ($1)`, [f]);
    await db.query(`delete from nodes where id = $1`, [f]);
    const r = await db.query<{ n: number }>(`select count(*)::int as n from notes`);
    expect(r.rows[0].n).toBe(0);
  });
});

describe("row level security", () => {
  it("owner B cannot see or update owner A's nodes", async () => {
    const f = await node("Physics", "field");
    await asUser(db, OWNER_B);
    const seen = await db.query<{ n: number }>(`select count(*)::int as n from nodes`);
    expect(seen.rows[0].n).toBe(0);
    const upd = await db.query(`update nodes set title = 'hacked' where id = $1`, [f]);
    expect(upd.affectedRows ?? 0).toBe(0);
  });
  it("owner B cannot insert rows owned by A", async () => {
    await asUser(db, OWNER_B);
    await expect(
      db.query(`insert into nodes (title, level, owner_id) values ('x', 'field', '00000000-0000-4000-8000-00000000000a')`),
    ).rejects.toThrow(/row-level security/i);
  });
});

describe("seed data and views", () => {
  it("seeds the built-in link types", async () => {
    const r = await db.query<{ name: string }>(`select name from link_types order by name`);
    expect(r.rows.map((x) => x.name)).toEqual(["derived_from", "example_of", "mentions", "prerequisite_of", "related", "uses"]);
  });
  it("storage_usage sums file sizes by bucket", async () => {
    await db.query(
      `insert into files (bucket, key, size, mime, original_name) values
       ('r2','a/1.pdf',100,'application/pdf','1.pdf'),('r2','a/2.pdf',50,'application/pdf','2.pdf'),('b2','a/3.pdf',7,'application/pdf','3.pdf')`,
    );
    const r = await db.query<{ bucket: string; bytes: number }>(`select bucket, bytes::int as bytes from storage_usage order by bucket`);
    expect(r.rows).toEqual([{ bucket: "b2", bytes: 7 }, { bucket: "r2", bytes: 150 }]);
  });
});
