import type { SupabaseClient } from "@supabase/supabase-js";
import { interactionOf, kindOf, type InteractionKind, type ParticleKind } from "./particles";
import type { NodeLevel } from "./types";

export type Interaction = {
  id: string;
  other: { id: string; title: string; kind: ParticleKind };
  direction: "out" | "in";
  origin: "text" | "manual" | "ai";
  kind: InteractionKind;
  text: string | null;
  /** The block holding the words (out interactions), to jump to them. */
  blockId: string | null;
};

type LinkRow = { id: string; source_id: string; target_id: string; origin: Interaction["origin"] | null; evidence: { text?: string; blockId?: string } | null };
type NodeRow = { id: string; title: string; level: NodeLevel; parent_id: string | null };

const ORDER: InteractionKind[] = ["strong", "em", "weak", "higgs"];

async function nodesWithParents(sb: SupabaseClient, ids: string[]): Promise<Map<string, NodeRow & { kind: ParticleKind }>> {
  const { data, error } = await sb.from("nodes").select("id, title, level, parent_id").in("id", ids);
  if (error) throw error;
  const rows = (data ?? []) as NodeRow[];
  const parentIds = [...new Set(rows.map((r) => r.parent_id).filter((p): p is string => !!p))];
  const { data: parents, error: pErr } = parentIds.length ? await sb.from("nodes").select("id, level").in("id", parentIds) : { data: [], error: null };
  if (pErr) throw pErr;
  const parentLevel = new Map(((parents ?? []) as { id: string; level: NodeLevel }[]).map((p) => [p.id, p.level]));
  return new Map(rows.map((r) => [r.id, { ...r, kind: kindOf(r.level, r.parent_id ? (parentLevel.get(r.parent_id) ?? null) : null) }]));
}

/** Every interaction of a particle that highlighted words make, both ways, strongest kinds first. */
export async function listInteractions(sb: SupabaseClient, nodeId: string): Promise<Interaction[]> {
  const cols = "id, source_id, target_id, origin, evidence";
  const [out, inn] = await Promise.all([
    sb.from("links").select(cols).eq("source_id", nodeId).eq("status", "approved").eq("origin", "text"),
    sb.from("links").select(cols).eq("target_id", nodeId).eq("status", "approved").eq("origin", "text"),
  ]);
  if (out.error) throw out.error;
  if (inn.error) throw inn.error;
  const seen = new Set<string>();
  const rows = [
    ...((out.data ?? []) as LinkRow[]).map((r) => ({ r, direction: "out" as const, otherId: r.target_id })),
    ...((inn.data ?? []) as LinkRow[]).map((r) => ({ r, direction: "in" as const, otherId: r.source_id })),
  ].filter((x) => !seen.has(`${x.direction}:${x.otherId}`) && !!seen.add(`${x.direction}:${x.otherId}`));
  const nodes = await nodesWithParents(sb, [nodeId, ...new Set(rows.map((x) => x.otherId))]);
  const self = nodes.get(nodeId);
  if (!self) return [];
  const list: Interaction[] = rows.flatMap(({ r, direction, otherId }) => {
    const other = nodes.get(otherId);
    if (!other) return [];
    return [
      {
        id: r.id,
        other: { id: other.id, title: other.title, kind: other.kind },
        direction,
        origin: r.origin ?? "manual",
        kind: interactionOf(self, other),
        text: r.evidence?.text || null,
        blockId: r.evidence?.blockId || null,
      },
    ];
  });
  return list.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.other.title.localeCompare(b.other.title));
}
