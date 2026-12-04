import { describe, expect, it } from "vitest";
import { applyMigration, asUser, freshDb, OWNER_A, OWNER_B } from "./setup";

const heading = (id: string, text: string) => ({ id, type: "heading", content: [{ type: "text", text }], children: [] });

describe("0003: node-level Phase 1 files move into the page", () => {
  it("appends a pdf/image/file block per loose file and attaches it to the page", async () => {
    const db = await freshDb({ upTo: "0002" });
    const node = (await db.query<{ id: string }>(`with f as (insert into nodes (title, level) values ('Field for Physics','field') returning id) insert into nodes (title, level, parent_id) select 'Physics', 'topic', id from f returning id`)).rows[0].id;
    await db.query(`insert into notes (node_id, content) values ($1, '[{"id":"p","type":"paragraph"}]')`, [node]);
    const pdf = (await db.query<{ id: string }>(`insert into files (node_id, bucket, key, size, mime, original_name, created_at) values ($1,'r2','a/1.pdf',1,'application/pdf','lec.pdf', now() - interval '2 min') returning id`, [node])).rows[0].id;
    const img = (await db.query<{ id: string }>(`insert into files (node_id, bucket, key, size, mime, original_name, created_at) values ($1,'supabase','a/2.png',1,'image/png','fig.png', now() - interval '1 min') returning id`, [node])).rows[0].id;
    const node2 = (await db.query<{ id: string }>(`with f as (insert into nodes (title, level) values ('Field for Chem','field') returning id) insert into nodes (title, level, parent_id) select 'Chem', 'topic', id from f returning id`)).rows[0].id;
    await db.query(`insert into files (node_id, bucket, key, size, mime, original_name) values ($1,'r2','a/3.zip',1,'application/zip','data.zip')`, [node2]);
    await applyMigration(db, "0003");
    await asUser(db, OWNER_A);

    const page = (await db.query<{ id: string; content: { type: string; props?: { url?: string; name?: string } }[] }>(`select id, content from notes where node_id = $1`, [node])).rows[0];
    expect(page.content.map((b) => b.type)).toEqual(["paragraph", "pdf", "image"]);
    expect(page.content[1].props).toMatchObject({ url: `/api/files/${pdf}`, name: "lec.pdf" });
    expect(page.content[2].props).toMatchObject({ url: `/api/files/${img}`, name: "fig.png" });
    const loose = await db.query<{ n: number }>(`select count(*)::int n from files where note_id is null`);
    expect(loose.rows[0].n).toBe(0);
    // A node without a page gets one
    const page2 = (await db.query<{ content: { type: string }[] }>(`select content from notes where node_id = $1`, [node2])).rows[0];
    expect(page2.content.map((b) => b.type)).toEqual(["file"]);
  });
});

describe("0003: note_referencing_file", () => {
  it("finds another page that still shows the file, and ignores the excluded page", async () => {
    const db = await freshDb();
    const a = (await db.query<{ id: string }>(`with f as (insert into nodes (title, level) values ('Field for A','field') returning id) insert into nodes (title, level, parent_id) select 'A', 'topic', id from f returning id`)).rows[0].id;
    const b = (await db.query<{ id: string }>(`with f as (insert into nodes (title, level) values ('Field for B','field') returning id) insert into nodes (title, level, parent_id) select 'B', 'topic', id from f returning id`)).rows[0].id;
    const fid = "11111111-2222-4333-8444-555555555555";
    const na = (await db.query<{ id: string }>(`insert into notes (node_id, content) values ($1, $2) returning id`, [a, JSON.stringify([{ type: "image", props: { url: `/api/files/${fid}` } }])])).rows[0].id;
    const nb = (await db.query<{ id: string }>(`insert into notes (node_id, content) values ($1, $2) returning id`, [b, JSON.stringify([{ type: "image", props: { url: `/api/files/${fid}` } }])])).rows[0].id;
    expect((await db.query<{ r: string }>(`select note_referencing_file($1, $2) r`, [fid, na])).rows[0].r).toBe(nb);
    await db.query(`update notes set content = '[]' where id = $1`, [nb]);
    expect((await db.query<{ r: string | null }>(`select note_referencing_file($1, $2) r`, [fid, na])).rows[0].r).toBeNull();
  });
});

describe("0003: search_headings", () => {
  it("finds matching headings (also nested), case-insensitive, excluding a page, owner-scoped", async () => {
    const db = await freshDb();
    const qt = (await db.query<{ id: string }>(`with f as (insert into nodes (title, level) values ('Field for Quantum Tunneling','field') returning id) insert into nodes (title, level, parent_id) select 'Quantum Tunneling', 'topic', id from f returning id`)).rows[0].id;
    const sf = (await db.query<{ id: string }>(`with f as (insert into nodes (title, level) values ('Field for Stellar fusion','field') returning id) insert into nodes (title, level, parent_id) select 'Stellar fusion', 'topic', id from f returning id`)).rows[0].id;
    await db.query(`insert into notes (node_id, content) values ($1, $2)`, [
      qt,
      JSON.stringify([heading("h1", "In Stellar cores"), { id: "x", type: "paragraph", content: [], children: [heading("h2", "stellar again")] }, heading("h3", "Spectrum")]),
    ]);
    await db.query(`insert into notes (node_id, content) values ($1, $2)`, [sf, JSON.stringify([heading("h4", "Stellar intro")])]);
    const r = await db.query<{ node_id: string; block_id: string; heading: string }>(`select * from search_headings('stellar', $1, 10)`, [sf]);
    expect(r.rows.map((x) => `${x.block_id}:${x.heading}`).sort()).toEqual(["h1:In Stellar cores", "h2:stellar again"]);
    await asUser(db, OWNER_B);
    expect((await db.query(`select * from search_headings('stellar', null, 10)`)).rows).toHaveLength(0);
  });
});
