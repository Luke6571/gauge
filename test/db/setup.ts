import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

export const OWNER_A = "00000000-0000-4000-8000-00000000000a";
export const OWNER_B = "00000000-0000-4000-8000-00000000000b";

const MIGRATIONS = path.resolve(__dirname, "../../supabase/migrations");

/** Apply one migration file (by filename prefix, e.g. "0002"). */
export async function applyMigration(db: PGlite, prefix: string): Promise<void> {
  const file = readdirSync(MIGRATIONS).find((f) => f.startsWith(prefix));
  if (!file) throw new Error(`No migration ${prefix}`);
  await db.exec("reset role;");
  await db.exec(readFileSync(path.join(MIGRATIONS, file), "utf8"));
}

/** Fresh in-memory Postgres with a stub of Supabase's auth schema, then the real migrations (all, or up to `upTo`). */
export async function freshDb(opts: { upTo?: string } = {}): Promise<PGlite> {
  const db = new PGlite({ extensions: { vector } });
  await db.exec(`
    create schema extensions;
    create schema auth;
    create role authenticated nologin;
    create role anon nologin;
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    grant usage on schema auth, extensions to authenticated;
    -- As Supabase does for new tables; a migration's own revoke then counts.
    alter default privileges in schema public grant all on tables to authenticated;
  `);
  const files = readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .filter((f) => !opts.upTo || f.slice(0, opts.upTo.length) <= opts.upTo);
  for (const f of files) await db.exec(readFileSync(path.join(MIGRATIONS, f), "utf8"));
  await asUser(db, OWNER_A);
  return db;
}

/** Act as an authenticated user (RLS applies). */
export async function asUser(db: PGlite, uid: string) {
  await db.exec(`reset role; set test.uid = '${uid}'; set role authenticated;`);
}
