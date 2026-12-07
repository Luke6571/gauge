import type { PGlite } from "@electric-sql/pglite";
import { beforeEach, describe, expect, it } from "vitest";
import { asUser, freshDb, OWNER_A, OWNER_B } from "./setup";

let db: PGlite;
type World = { field: string; topic: string; note: string };
let a: World;
let b: World;

const id = async (sql: string, args: unknown[] = []) => (await db.query<{ id: string }>(sql, args)).rows[0].id;
/** As the connector runs: no row security. */
const asServer = () => db.exec("reset role; set test.uid = '';");
/** Files are recorded by the server, for whoever uploaded them. */
const addFile = async (owner: string, over: { node?: string; note?: string; key?: string; size?: number } = {}) => {
  await asServer();
  return id(
    `insert into files (owner_id, node_id, note_id, bucket, key, size, mime, original_name) values ($1,$2,$3,'r2',$4,$5,'application/pdf','x.pdf') returning id`,
    [owner, over.node ?? null, over.note ?? null, over.key ?? `${owner}/${crypto.randomUUID()}.pdf`, over.size ?? 1],
  );
};
const addLink = (owner: string, from: string, to: string) =>
  id(`insert into links (owner_id, source_id, target_id, type_id) select $1, $2, $3, id from link_types where name = 'mentions' returning id`, [owner, from, to]);

async function world(owner: string): Promise<World> {
  await asUser(db, owner);
  const field = await id(`insert into nodes (title, level) values ('Physics', 'field') returning id`);
  const topic = await id(`insert into nodes (title, level, parent_id) values ('QM', 'topic', $1) returning id`, [field]);
  const note = await id(`insert into notes (node_id) values ($1) returning id`, [topic]);
  return { field, topic, note };
}

beforeEach(async () => {
  db = await freshDb();
  a = await world(OWNER_A);
  b = await world(OWNER_B);
});

const REFUSED = /different owner|not found/i;

describe("rows only point at their own owner's rows", () => {
  it("refuses a page under someone else's page", async () => {
    await expect(id(`insert into nodes (title, level, parent_id) values ('x', 'topic', $1) returning id`, [a.field])).rejects.toThrow(REFUSED);
    await expect(db.query(`update nodes set parent_id = $1 where id = $2`, [a.field, b.topic])).rejects.toThrow(REFUSED);
  });
  it("refuses a note on someone else's page", async () => {
    const bare = await id(`insert into nodes (title, level, parent_id) values ('y', 'topic', $1) returning id`, [b.field]);
    await expect(id(`insert into notes (node_id) values ($1) returning id`, [a.topic])).rejects.toThrow(REFUSED);
    await expect(db.query(`update notes set node_id = $1 where id = $2`, [a.topic, b.note])).rejects.toThrow(REFUSED);
    await expect(id(`insert into notes (node_id) values ($1) returning id`, [bare])).resolves.toBeTruthy();
  });
  it("refuses a link to or from someone else's page", async () => {
    await expect(addLink(OWNER_B, b.topic, a.topic)).rejects.toThrow(REFUSED);
    await expect(addLink(OWNER_B, a.topic, b.topic)).rejects.toThrow(REFUSED);
    await expect(addLink(OWNER_B, b.topic, b.field)).resolves.toBeTruthy();
  });
  it("refuses a file on someone else's page or note", async () => {
    await expect(addFile(OWNER_B, { node: a.topic })).rejects.toThrow(REFUSED);
    await expect(addFile(OWNER_B, { note: a.note })).rejects.toThrow(REFUSED);
    await expect(addFile(OWNER_B, { node: b.topic, note: b.note })).resolves.toBeTruthy();
  });
  it("holds for the server too, which row security does not stop", async () => {
    await asServer();
    await expect(id(`insert into nodes (title, level, parent_id, owner_id) values ('x', 'topic', $1, $2) returning id`, [a.field, OWNER_B])).rejects.toThrow(/different owner/i);
    await expect(id(`insert into notes (node_id, owner_id) values ($1, $2) returning id`, [a.topic, OWNER_B])).rejects.toThrow(/different owner/i);
    await expect(db.query(`update notes set owner_id = $1 where id = $2`, [OWNER_B, a.note])).rejects.toThrow(/different owner/i);
  });
  it("still lets a page with a note and files be deleted", async () => {
    const file = await addFile(OWNER_B, { node: b.topic, note: b.note });
    await asUser(db, OWNER_B);
    await db.query(`delete from nodes where id = $1`, [b.topic]);
    const r = await db.query(`select node_id, note_id from files where id = $1`, [file]);
    expect(r.rows).toEqual([{ node_id: null, note_id: null }]);
  });
});

describe("stored files", () => {
  const NAME = "0b6c7a1e-1111-4222-8333-444455556666";
  it.each([`${OWNER_A}/${NAME}.pdf`, `${OWNER_B}/../${OWNER_A}/${NAME}.pdf`, `${OWNER_B}/x.pdf`, `${OWNER_B}/${NAME}.pdf\n`])("can't be filed as %j", async (key) => {
    await expect(addFile(OWNER_B, { key })).rejects.toThrow(/files_key_owner/);
  });
  it.each([`${OWNER_B}/${NAME}.pdf`, `${OWNER_B}/${NAME}`])("are filed under their owner's id: %s", async (key) => {
    await expect(addFile(OWNER_B, { key })).resolves.toBeTruthy();
  });
  it("are at most 200 MB each", async () => {
    await expect(addFile(OWNER_B, { size: 200 * 1024 ** 2 + 1 })).rejects.toThrow(/files_size_max/);
    await expect(addFile(OWNER_B, { size: 200 * 1024 ** 2 })).resolves.toBeTruthy();
  });
  it("can't be made up or resized by people, who could fill or dodge the shared limit; moving them still works", async () => {
    const file = await addFile(OWNER_B, { size: 50 });
    await asUser(db, OWNER_B);
    await expect(
      db.query(`insert into files (bucket, key, size, mime, original_name) values ('r2', $1, 1, 'application/pdf', 'x')`, [`${OWNER_B}/${crypto.randomUUID()}`]),
    ).rejects.toThrow(/permission denied/);
    await expect(db.query(`update files set size = 1`)).rejects.toThrow(/permission denied/);
    await expect(db.query(`update files set key = key`)).rejects.toThrow(/permission denied/);
    expect((await db.query(`update files set note_id = $1 where id = $2`, [b.note, file])).affectedRows).toBe(1);
  });
  it("count towards one total for everyone", async () => {
    await addFile(OWNER_B, { size: 50 });
    await addFile(OWNER_A, { size: 100 });
    await asUser(db, OWNER_B);
    const r = await db.query(`select bucket, bytes::int as bytes from storage_totals()`);
    expect(r.rows).toEqual([{ bucket: "r2", bytes: 150 }]);
  });
  it("keep the total from people who are not signed in", async () => {
    await db.exec("reset role; set role anon;");
    await expect(db.query(`select * from storage_totals()`)).rejects.toThrow(/permission denied/);
  });
});

describe("heading search", () => {
  const headings = (n: number) => JSON.stringify(Array.from({ length: n }, (_, i) => ({ id: `h${i}`, type: "heading", content: [{ type: "text", text: "Spin" }], children: [] })));
  beforeEach(async () => {
    await db.query(`update notes set content = $1 where id = $2`, [headings(1), b.note]);
    await asUser(db, OWNER_A);
    await db.query(`update notes set content = $1 where id = $2`, [headings(12), a.note]);
  });
  it("finds one person's headings when the server asks for them, however many others match", async () => {
    await asServer();
    const r = await db.query<{ node_id: string }>(`select node_id from search_headings('Spin', null, 10, $1)`, [OWNER_B]);
    expect(r.rows).toEqual([{ node_id: b.topic }]);
  });
  it("finds only your own when you search", async () => {
    await asUser(db, OWNER_B);
    const r = await db.query<{ node_id: string }>(`select node_id from search_headings('Spin', null)`);
    expect(r.rows).toEqual([{ node_id: b.topic }]);
  });
});

describe("Claude keys", () => {
  it("can be neither read nor added by people, only by the server", async () => {
    await asServer();
    await db.query(`insert into mcp_tokens (user_id, token_hash) values ($1, 'h')`, [OWNER_B]);
    await asUser(db, OWNER_B);
    await expect(db.query(`select * from mcp_tokens`)).rejects.toThrow(/permission denied/);
    await expect(db.query(`insert into mcp_tokens (user_id, token_hash) values ($1, 'mine')`, [OWNER_A])).rejects.toThrow(/permission denied/);
  });
});
