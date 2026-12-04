import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { readFileSync } from "node:fs";
import path from "node:path";

export const OWNER_A = "00000000-0000-4000-8000-00000000000a";
export const OWNER_B = "00000000-0000-4000-8000-00000000000b";

/** Fresh in-memory Postgres with a stub of Supabase's auth schema, then the real migration. */
export async function freshDb(): Promise<PGlite> {
  const db = new PGlite({ extensions: { vector } });
  await db.exec(`
    create schema extensions;
    create schema auth;
    create role authenticated nologin;
    create role anon nologin;
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth, extensions to authenticated;
  `);
  const sql = readFileSync(path.resolve(__dirname, "../../supabase/migrations/0001_init.sql"), "utf8");
  await db.exec(sql);
  await db.exec(`grant all on all tables in schema public to authenticated;`);
  await asUser(db, OWNER_A);
  return db;
}

/** Act as an authenticated user (RLS applies). */
export async function asUser(db: PGlite, uid: string) {
  await db.exec(`reset role; set test.uid = '${uid}'; set role authenticated;`);
}
