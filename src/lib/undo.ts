import type { SupabaseClient } from "@supabase/supabase-js";
import type { NodeLevel } from "./types";

/** Where a particle sits: everything a move or drop can change about it. */
export type Placement = { parent_id: string | null; level: NodeLevel; sort_order: number | null; x: number | null; y: number | null; pinned: boolean };
type Snap = Placement & { title: string };

/** What one move changed, so ⌘Z can put it back: each touched particle before and after. */
export type UndoRecord = { label: string; rows: { id: string; title: string; before: Placement; after: Placement }[] };

const KEYS = ["parent_id", "level", "sort_order", "x", "y", "pinned"] as const;

/** The placement of each of these particles now. */
export async function snapshot(sb: SupabaseClient, ids: string[]): Promise<Map<string, Snap>> {
  const out = new Map<string, Snap>();
  if (!ids.length) return out;
  const { data, error } = await sb.from("nodes").select("id, title, parent_id, level, sort_order, x, y, pinned").in("id", [...new Set(ids)]);
  if (error) throw error;
  for (const r of (data ?? []) as (Partial<Snap> & { id: string; title: string; level: NodeLevel })[]) {
    out.set(r.id, {
      title: r.title,
      parent_id: r.parent_id ?? null,
      level: r.level,
      sort_order: r.sort_order ?? null,
      x: r.x ?? null,
      y: r.y ?? null,
      pinned: !!r.pinned,
    });
  }
  return out;
}

const placement = (s: Snap): Placement => Object.fromEntries(KEYS.map((k) => [k, s[k]])) as Placement;
const same = (a: Placement, b: Placement) => KEYS.every((k) => a[k] === b[k]);

/** The rows whose placement changed between the two snapshots. */
export function recordOf(label: string, before: Map<string, Snap>, after: Map<string, Snap>): UndoRecord {
  const rows: UndoRecord["rows"] = [];
  for (const [id, b] of before) {
    const a = after.get(id);
    if (a && !same(placement(b), placement(a))) rows.push({ id, title: a.title, before: placement(b), after: placement(a) });
  }
  return { label, rows };
}

/** Put a move back, but only if nothing it touched has moved since (a rename doesn't count). */
export async function restore(sb: SupabaseClient, record: UndoRecord): Promise<void> {
  const now = await snapshot(sb, record.rows.map((r) => r.id));
  for (const r of record.rows) {
    const cur = now.get(r.id);
    if (!cur || !same(placement(cur), r.after)) throw new Error(`Can't undo: ${cur?.title ?? r.title} has changed since.`);
  }
  for (const r of record.rows) {
    const { error } = await sb.from("nodes").update(r.before).eq("id", r.id);
    if (error) throw error;
  }
}
