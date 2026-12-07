import type { SupabaseClient } from "@supabase/supabase-js";

const OWNED = new Set(["nodes", "notes", "files", "links", "suggestions"]);
type Row = Record<string, unknown>;

const refuse = (what: string) => (): never => {
  throw new Error(`The connector cannot ${what}`);
};

/**
 * The connector's only way to the database. It runs as the server, which row security does not stop, so this applies
 * the owner to everything instead: reads, changes and deletes reach only their rows, and new rows are theirs.
 * Anything not listed here is refused, so a new tool cannot reach other people's notes by forgetting a filter.
 */
export function ownedClient(sb: SupabaseClient, ownerId: string): SupabaseClient {
  const mine = (row: Row): Row => ({ ...row, owner_id: ownerId });

  function from(table: string) {
    const t = sb.from(table);
    if (table === "link_types") {
      const change = refuse("change link types");
      return { select: t.select.bind(t), insert: change, update: change, upsert: change, delete: change };
    }
    if (!OWNED.has(table)) return refuse(`use ${table}`)();
    return {
      select: (...args: Parameters<typeof t.select>) => t.select(...args).eq("owner_id", ownerId),
      insert: (rows: Row | Row[]) => t.insert(Array.isArray(rows) ? rows.map(mine) : mine(rows)),
      update: (values: Row) => t.update(mine(values)).eq("owner_id", ownerId),
      delete: () => t.delete().eq("owner_id", ownerId),
      upsert: refuse("upsert: it could overwrite someone else's row"),
    };
  }

  function rpc(name: string, args: Row = {}) {
    if (name !== "search_headings") return refuse(`call ${name}`)();
    return sb.rpc(name, { ...args, for_owner: ownerId });
  }

  return { from, rpc } as unknown as SupabaseClient;
}
