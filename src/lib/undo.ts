import type { SupabaseClient } from "@supabase/supabase-js";
import { kindOf, kindsUnder } from "./particles";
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

/**
 * Put a move back, but only if nothing it touched has moved since (a rename doesn't count), each old place
 * still exists, and whatever is inside each particle now still fits the kind it goes back to. Checks first,
 * then writes; only placement columns are written.
 */
export async function restore(sb: SupabaseClient, record: UndoRecord): Promise<void> {
  const ids = record.rows.map((r) => r.id);
  const now = await snapshot(sb, ids);
  const changed = (title: string) => new Error(`Can't undo: ${title} has changed since.`);
  for (const r of record.rows) {
    const cur = now.get(r.id);
    if (!cur || !same(placement(cur), r.after)) throw changed(cur?.title ?? r.title);
  }
  // Where each particle goes back to, as it will be once the record is put back.
  const back = new Map(record.rows.map((r) => [r.id, r.before]));
  const outside = [...new Set(record.rows.map((r) => r.before.parent_id).filter((p): p is string => !!p && !back.has(p)))];
  const parents = await snapshot(sb, outside);
  const levelOfParent = (id: string | null) => (id ? (back.get(id)?.level ?? parents.get(id)?.level ?? null) : null);
  const { data: kids, error: kidsErr } = await sb.from("nodes").select("id, level, parent_id").in("parent_id", ids);
  if (kidsErr) throw kidsErr;
  for (const r of record.rows) {
    const title = now.get(r.id)!.title;
    if (r.before.parent_id && !back.has(r.before.parent_id) && !parents.has(r.before.parent_id)) throw changed(title);
    const kind = kindOf(r.before.level, levelOfParent(r.before.parent_id));
    const fits = kindsUnder(kind);
    const inside = ((kids ?? []) as { id: string; level: NodeLevel; parent_id: string }[]).filter((k) => k.parent_id === r.id && !back.has(k.id));
    if (inside.some((k) => !fits.includes(kindOf(k.level, r.before.level)))) throw changed(title);
  }
  for (const r of record.rows) {
    const row = Object.fromEntries(KEYS.map((k) => [k, r.before[k]]));
    const { error } = await sb.from("nodes").update(row).eq("id", r.id);
    if (error) throw error;
  }
}
