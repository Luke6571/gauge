import type { SupabaseClient } from "@supabase/supabase-js";
import { everyRow } from "../every-row";
import type { MapLink, MapNode } from "./collapse";

/** Everything the map needs, in one go: nodes (with saved positions) and approved links. Without decay, nothing fades. */
export async function loadGraph(
  sb: SupabaseClient,
  decay = false,
): Promise<{ nodes: MapNode[]; links: MapLink[]; types: { name: string; colour: string }[] }> {
  const [n, t, l] = await Promise.all([
    everyRow<MapNode>(() => sb.from("nodes").select("id, title, level, parent_id, x, y, pinned, colour, sort_order, excited_at, symbol, hidden").order("title")),
    sb.from("link_types").select("id, name, colour").order("name"),
    everyRow(() => sb.from("links").select("source_id, target_id, type_id").eq("status", "approved").eq("origin", "text")),
  ]);
  for (const r of [n, t, l]) if (r.error) throw r.error;
  const nodes = ((n.data ?? []) as MapNode[]).map((x) => (decay ? x : { ...x, excited_at: undefined }));
  const known = new Set(nodes.map((x) => x.id));
  const typeRows = (t.data ?? []) as { id: string; name: string; colour: string }[];
  const typeById = new Map(typeRows.map((x) => [x.id, x]));
  const links = ((l.data ?? []) as { source_id: string; target_id: string; type_id: string }[])
    .filter((x) => known.has(x.source_id) && known.has(x.target_id) && typeById.has(x.type_id))
    .map((x) => ({ source: x.source_id, target: x.target_id, type: typeById.get(x.type_id)!.name, colour: typeById.get(x.type_id)!.colour }));
  return { nodes, links, types: typeRows.map(({ name, colour }) => ({ name, colour })) };
}
