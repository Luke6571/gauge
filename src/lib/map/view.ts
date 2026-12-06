import type { NodeLevel } from "@/lib/types";
import type { MapLink, MapNode } from "./collapse";

export const LEVEL_LABEL = ["fields", "topics", "concepts", "details"] as const;

const BASE: Record<NodeLevel, number> = { field: 16, topic: 11, concept: 7, detail: 5 };
/** Bigger for higher levels and for nodes with more underneath them. */
export const nodeSize = (level: NodeLevel, descendants: number) => BASE[level] + Math.log2(1 + descendants);

/** Title search for the map's search box: prefix matches first. */
export function searchNodes(nodes: MapNode[], query: string, limit = 8): MapNode[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits = nodes.filter((n) => n.title.toLowerCase().includes(q));
  const starts = (n: MapNode) => (n.title.toLowerCase().startsWith(q) ? 0 : 1);
  return hits.sort((a, b) => starts(a) - starts(b) || a.title.localeCompare(b.title)).slice(0, limit);
}

/** Parent, grandparent, … up to the field. */
export function ancestorsOf(nodes: MapNode[], id: string): string[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out: string[] = [];
  let cur = byId.get(id)?.parent_id;
  while (cur && byId.has(cur) && !out.includes(cur)) {
    out.push(cur);
    cur = byId.get(cur)!.parent_id;
  }
  return out;
}

/** How many nodes sit underneath each node. */
export function descendantCounts(nodes: MapNode[]): Map<string, number> {
  const counts = new Map(nodes.map((n) => [n.id, 0]));
  for (const n of nodes) for (const a of ancestorsOf(nodes, n.id)) counts.set(a, (counts.get(a) ?? 0) + 1);
  return counts;
}

/** Everything underneath a node (children, grandchildren, …). */
export function descendantsOf(nodes: MapNode[], id: string): string[] {
  const kids = new Map<string, string[]>();
  for (const n of nodes) if (n.parent_id) (kids.get(n.parent_id) ?? kids.set(n.parent_id, []).get(n.parent_id)!).push(n.id);
  const out: string[] = [];
  const walk = (x: string) => (kids.get(x) ?? []).forEach((k) => (out.push(k), walk(k)));
  walk(id);
  return out;
}

/** Dragging a node carries its whole branch, so zooming in still finds its contents around it. */
export const dragGroup = (nodes: MapNode[], id: string) => [id, ...descendantsOf(nodes, id)];

/** The links drawn as one line between two particles on the map: each link's own ends, the `from` side first. */
export function linksBehind(nodes: MapNode[], links: MapLink[], shown: Set<string>, from: string, to: string): { from: string; to: string }[] {
  const parent = new Map(nodes.map((n) => [n.id, n.parent_id]));
  const standIn = (id: string) => {
    const seen = new Set<string>();
    let cur: string | null | undefined = id;
    while (cur && !shown.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      cur = parent.get(cur);
    }
    return cur;
  };
  const out: { from: string; to: string }[] = [];
  for (const l of links) {
    const s = standIn(l.source);
    const t = standIn(l.target);
    if (s === from && t === to) out.push({ from: l.source, to: l.target });
    else if (s === to && t === from) out.push({ from: l.target, to: l.source });
  }
  return out;
}
