import { beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { applyMigration, asUser, freshDb, OWNER_A, OWNER_B } from "./setup";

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
    const f = await node("Physics", "topic", await node("Science", "field"));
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
    await db.exec("reset role"); // only the server records files
    await db.query(
      `insert into files (bucket, key, size, mime, original_name) values
       ('r2','${OWNER_A}/0b6c7a1e-1111-4222-8333-444455556661.pdf',100,'application/pdf','1.pdf'),('r2','${OWNER_A}/0b6c7a1e-1111-4222-8333-444455556662.pdf',50,'application/pdf','2.pdf'),('b2','${OWNER_A}/0b6c7a1e-1111-4222-8333-444455556663.pdf',7,'application/pdf','3.pdf')`,
    );
    const r = await db.query<{ bucket: string; bytes: number }>(`select bucket, bytes::int as bytes from storage_usage order by bucket`);
    expect(r.rows).toEqual([{ bucket: "b2", bytes: 7 }, { bucket: "r2", bytes: 150 }]);
  });
});

describe("particles migration (0006)", () => {
  const field = () => node("Physics", "field");
  it("caps description at 500 and symbol at 16 characters", async () => {
    await expect(db.query(`insert into nodes (title, level, description) values ('F', 'field', $1)`, ["x".repeat(501)])).rejects.toThrow();
    await expect(db.query(`insert into nodes (title, level, symbol) values ('F', 'field', $1)`, ["x".repeat(17)])).rejects.toThrow();
  });
  it("accepts only #rrggbb colours", async () => {
    await expect(db.query(`insert into nodes (title, level, colour) values ('F', 'field', 'red')`)).rejects.toThrow();
    await expect(db.query(`insert into nodes (title, level, colour) values ('F', 'field', '#0B7895')`)).resolves.toBeTruthy();
  });
  it("starts a particle excited, visible and not a sample", async () => {
    const id = await field();
    const r = await db.query<{ hidden: boolean; is_sample: boolean; age: number }>(
      `select hidden, is_sample, extract(epoch from now() - excited_at) as age from nodes where id = $1`,
      [id],
    );
    expect(r.rows[0]).toMatchObject({ hidden: false, is_sample: false });
    expect(Number(r.rows[0].age)).toBeLessThan(60);
  });
  it("refuses notes on fields but not on hadrons", async () => {
    const f = await field();
    const t = await node("QM", "topic", f);
    await expect(db.query(`insert into notes (node_id) values ($1)`, [f])).rejects.toThrow(/particles, not notes/);
    await expect(db.query(`insert into notes (node_id) values ($1)`, [t])).resolves.toBeTruthy();
  });
  it("marks where existing links came from", async () => {
    const old = await freshDb({ upTo: "0005" });
    const q = async (sql: string, p: unknown[] = []) => (await old.query<{ id: string }>(sql, p)).rows;
    const [f] = await q(`insert into nodes (title, level) values ('F', 'field') returning id`);
    const [a] = await q(`insert into nodes (title, level, parent_id) values ('A', 'topic', $1) returning id`, [f.id]);
    const [b] = await q(`insert into nodes (title, level, parent_id) values ('B', 'topic', $1) returning id`, [f.id]);
    const [type] = await q(`select id from link_types where name = 'mentions'`);
    const [rel] = await q(`select id from link_types where name = 'related'`);
    await q(`insert into links (source_id, target_id, type_id, status, evidence) values ($1, $2, $3, 'approved', '{"text":"x"}')`, [a.id, b.id, type.id]);
    await q(`insert into links (source_id, target_id, type_id, status) values ($1, $2, $3, 'suggested')`, [b.id, a.id, rel.id]);
    await applyMigration(old, "0006");
    await asUser(old, OWNER_A);
    const rows = (await old.query<{ status: string; origin: string }>(`select status, origin from links order by status`)).rows;
    expect(rows).toEqual([{ status: "approved", origin: "text" }, { status: "suggested", origin: "ai" }]);
  });
});

describe("link origins backfill (0007)", () => {
  it("marks text links and AI suggestions saved after 0006 without an origin", async () => {
    const old = await freshDb({ upTo: "0006" });
    const q = async (sql: string, p: unknown[] = []) => (await old.query<{ id: string }>(sql, p)).rows;
    const [f] = await q(`insert into nodes (title, level) values ('F', 'field') returning id`);
    const [a] = await q(`insert into nodes (title, level, parent_id) values ('A', 'topic', $1) returning id`, [f.id]);
    const [b] = await q(`insert into nodes (title, level, parent_id) values ('B', 'topic', $1) returning id`, [f.id]);
    const [c] = await q(`insert into nodes (title, level, parent_id) values ('C', 'topic', $1) returning id`, [f.id]);
    const [mentions] = await q(`select id from link_types where name = 'mentions'`);
    const [rel] = await q(`select id from link_types where name = 'related'`);
    // As round 1 wrote them: no origin given, so the default 'manual'
    await q(`insert into links (source_id, target_id, type_id, status, evidence) values ($1, $2, $3, 'approved', '{"text":"x"}')`, [a.id, b.id, mentions.id]);
    await q(`insert into links (source_id, target_id, type_id, status, evidence) values ($1, $2, $3, 'suggested', '{"phrase":"y"}')`, [a.id, c.id, mentions.id]);
    await q(`insert into links (source_id, target_id, type_id, status) values ($1, $2, $3, 'approved')`, [b.id, c.id, rel.id]);
    await applyMigration(old, "0007");
    await asUser(old, OWNER_A);
    const rows = (await old.query<{ status: string; origin: string; t: string }>(
      `select l.status, l.origin, t.name as t from links l join link_types t on t.id = l.type_id order by t.name, l.status`,
    )).rows;
    expect(rows).toEqual([
      { status: "approved", origin: "text", t: "mentions" },
      { status: "suggested", origin: "ai", t: "mentions" },
      { status: "approved", origin: "manual", t: "related" },
    ]);
  });
});
