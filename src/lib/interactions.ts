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
};

type LinkRow = { id: string; source_id: string; target_id: string; origin: Interaction["origin"] | null; evidence: { text?: string } | null };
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

/** Every approved interaction of a particle, both ways, strongest kinds first. */
export async function listInteractions(sb: SupabaseClient, nodeId: string): Promise<Interaction[]> {
  const cols = "id, source_id, target_id, origin, evidence";
  const [out, inn] = await Promise.all([
    sb.from("links").select(cols).eq("source_id", nodeId).eq("status", "approved"),
    sb.from("links").select(cols).eq("target_id", nodeId).eq("status", "approved"),
  ]);
  if (out.error) throw out.error;
  if (inn.error) throw inn.error;
  const rows = [
    ...((out.data ?? []) as LinkRow[]).map((r) => ({ r, direction: "out" as const, otherId: r.target_id })),
    ...((inn.data ?? []) as LinkRow[]).map((r) => ({ r, direction: "in" as const, otherId: r.source_id })),
  ];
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
      },
    ];
  });
  return list.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.other.title.localeCompare(b.other.title));
}

/** Join two particles by hand. */
export async function addInteraction(sb: SupabaseClient, { sourceId, targetId }: { sourceId: string; targetId: string }): Promise<void> {
  if (sourceId === targetId) throw new Error("A particle can’t interact with itself");
  const ends = await nodesWithParents(sb, [sourceId, targetId]);
  if (!ends.has(sourceId) || !ends.has(targetId)) throw new Error("That particle no longer exists");
  const [ab, ba] = await Promise.all([
    sb.from("links").select("id").eq("source_id", sourceId).eq("target_id", targetId).eq("status", "approved"),
    sb.from("links").select("id").eq("source_id", targetId).eq("target_id", sourceId).eq("status", "approved"),
  ]);
  if (ab.error) throw ab.error;
  if (ba.error) throw ba.error;
  if ((ab.data ?? []).length || (ba.data ?? []).length) throw new Error("These two already interact");
  const { data: type, error: tErr } = await sb.from("link_types").select("id").eq("name", "related").maybeSingle();
  if (tErr) throw tErr;
  if (!type) throw new Error("Link type 'related' is missing; run migrations");
  const { error } = await sb
    .from("links")
    .insert({ source_id: sourceId, target_id: targetId, type_id: (type as { id: string }).id, status: "approved", origin: "manual" });
  if (error) throw error;
}

/** Remove a hand-made (or accepted AI) interaction; text ones go by removing the link in the text. */
export async function removeInteraction(sb: SupabaseClient, id: string): Promise<void> {
  const { data, error } = await sb.from("links").select("origin").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) return;
  if ((data as { origin: string | null }).origin === "text") throw new Error("This one comes from the text — remove the link there");
  const { error: dErr } = await sb.from("links").delete().eq("id", id);
  if (dErr) throw dErr;
}
