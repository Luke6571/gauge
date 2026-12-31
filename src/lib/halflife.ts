import { everyRow } from "@/lib/every-row";
import type { SupabaseClient } from "@supabase/supabase-js";
import { kindOf, type ParticleKind } from "./particles";
import type { NodeLevel } from "./types";

const DAY = 86_400_000;
const MONTH = 30 * DAY;
const WAIT = 7 * DAY;

/** How bright a particle still is: loses 10% a month since it was last excited, never under 40%. */
export function freshness(excitedAt: string | Date, now: Date): number {
  const months = Math.max(0, now.getTime() - new Date(excitedAt).getTime()) / MONTH;
  return Math.max(0.4, 1 - 0.1 * months);
}

export const isDecaying = (f: number) => f < 0.6;

export type ExciteState = { freshness: number; decaying: boolean; pendingSince: string | null; nextAllowed: string | null };

type Halflife = { level: NodeLevel; excited_at: string; excite_pending_at: string | null };

/** Where a particle stands; fields are folders and never decay. */
export function exciteState(node: Halflife, now: Date): ExciteState {
  if (node.level === "field") return { freshness: 1, decaying: false, pendingSince: null, nextAllowed: null };
  const f = freshness(node.excited_at, now);
  const decaying = isDecaying(f);
  const pendingSince = decaying ? node.excite_pending_at : null;
  const nextAllowed = pendingSince ? new Date(new Date(pendingSince).getTime() + WAIT).toISOString() : null;
  return { freshness: f, decaying, pendingSince, nextAllowed };
}

async function read(sb: SupabaseClient, id: string): Promise<Halflife> {
  const { data, error } = await sb.from("nodes").select("level, excited_at, excite_pending_at").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("That particle no longer exists");
  return data as Halflife;
}

async function write(sb: SupabaseClient, id: string, row: Partial<Halflife>) {
  const { error } = await sb.from("nodes").update(row).eq("id", id);
  if (error) throw error;
}

const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** Excite a particle. A decaying one needs a second Excite at least 7 days after the first. */
export async function exciteParticle(sb: SupabaseClient, id: string, now = new Date()): Promise<ExciteState> {
  const node = await read(sb, id);
  const state = exciteState(node, now);
  const stamp = now.toISOString();
  if (!state.decaying || (state.nextAllowed && now.getTime() >= new Date(state.nextAllowed).getTime())) {
    await write(sb, id, { excited_at: stamp, excite_pending_at: null });
    return exciteState({ ...node, excited_at: stamp, excite_pending_at: null }, now);
  }
  if (state.nextAllowed) throw new Error(`Excite again on ${shortDate(state.nextAllowed)}`);
  await write(sb, id, { excite_pending_at: stamp });
  return exciteState({ ...node, excite_pending_at: stamp }, now);
}

/** Opening a particle re-excites it, unless it is a field, or decaying (then it needs Excite) with decay turned on. */
export async function touchParticle(sb: SupabaseClient, id: string, now = new Date(), decay = true): Promise<void> {
  const node = await read(sb, id);
  if (node.level === "field" || (decay && exciteState(node, now).decaying)) return;
  await write(sb, id, { excited_at: now.toISOString(), excite_pending_at: null });
}

export type Decaying = {
  id: string;
  title: string;
  kind: ParticleKind;
  field: { id: string; title: string; colour: string | null };
  state: ExciteState;
};

type Row = Halflife & { id: string; title: string; parent_id: string | null; colour: string | null };

/** Every decaying particle, least fresh first. */
export async function listDecaying(sb: SupabaseClient, now = new Date()): Promise<Decaying[]> {
  const { data, error } = await everyRow(() => sb.from("nodes").select("id, title, level, parent_id, colour, excited_at, excite_pending_at"));
  if (error) throw error;
  const rows = (data ?? []) as Row[];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const fieldOf = (r: Row) => {
    let cur: Row | undefined = r;
    for (let i = 0; cur && cur.level !== "field" && i < 5; i++) cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
    return cur?.level === "field" ? cur : null;
  };
  const out: Decaying[] = [];
  for (const r of rows) {
    const state = exciteState(r, now);
    const field = fieldOf(r);
    if (!state.decaying || !field) continue;
    const parent = r.parent_id ? byId.get(r.parent_id) : undefined;
    out.push({
      id: r.id,
      title: r.title,
      kind: kindOf(r.level, parent?.level ?? null),
      field: { id: field.id, title: field.title, colour: field.colour ?? null },
      state,
    });
  }
  return out.sort((a, b) => a.state.freshness - b.state.freshness || a.title.localeCompare(b.title));
}
