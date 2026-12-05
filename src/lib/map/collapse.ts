import { LEVELS } from "@/lib/levels";
import type { NodeLevel } from "@/lib/types";

export type MapNode = {
  id: string;
  title: string;
  level: NodeLevel;
  parent_id: string | null;
  x: number | null;
  y: number | null;
  pinned: boolean;
  /** A field's chosen colour (#rrggbb) and its place in the user's order. */
  colour?: string | null;
  sort_order?: number | null;
  /** A field the user keeps off the map (it can still be ticked on). */
  hidden?: boolean;
  /** A short TeX symbol shown after the name. */
  symbol?: string | null;
  /** When it was last excited (half-life). */
  excited_at?: string;
};
export type MapLink = { source: string; target: string; type: string; colour: string };
export type MapEdge = { key: string; source: string; target: string; weight: number; types: string[] };

export type Depth = 0 | 1 | 2 | 3;

/** Camera ratio (smaller = zoomed in) → deepest level shown: fields, topics, concepts, details. */
export function depthForRatio(ratio: number): Depth {
  if (ratio > 0.6) return 0;
  if (ratio > 0.3) return 1;
  if (ratio > 0.12) return 2;
  return 3;
}

export const depthOf = (n: Pick<MapNode, "level">) => LEVELS.indexOf(n.level) as Depth;

/** Each node's field (top-level ancestor). */
export function fieldOf(nodes: MapNode[]): Map<string, string> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out = new Map<string, string>();
  const find = (id: string, seen = new Set<string>()): string => {
    if (out.has(id)) return out.get(id)!;
    const n = byId.get(id)!;
    const parent = n.parent_id && byId.has(n.parent_id) && !seen.has(n.parent_id) ? n.parent_id : null;
    const f = parent ? find(parent, seen.add(id)) : id;
    out.set(id, f);
    return f;
  };
  nodes.forEach((n) => find(n.id));
  return out;
}

/**
 * What the map shows at a zoom depth: visible nodes, links merged onto their nearest visible
 * ancestors (weight = how many), and faint parent→child lines.
 */
export function collapseGraph(
  nodes: MapNode[],
  links: MapLink[],
  opts: { depth: Depth; expanded: Set<string>; fields?: Set<string> | null; types?: Set<string> | null },
) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const field = fieldOf(nodes);
  const children = new Map<string, MapNode[]>();
  for (const n of nodes) {
    if (n.parent_id && byId.has(n.parent_id)) {
      children.set(n.parent_id, [...(children.get(n.parent_id) ?? []), n]);
    }
  }

  const visibleIds = new Set<string>();
  const visit = (n: MapNode, parentVisible: boolean, parentExpanded: boolean) => {
    const shown =
      (!opts.fields || opts.fields.has(field.get(n.id)!)) &&
      (depthOf(n) <= opts.depth || (parentVisible && parentExpanded));
    if (shown) visibleIds.add(n.id);
    for (const c of children.get(n.id) ?? []) visit(c, shown, shown && opts.expanded.has(n.id));
  };
  nodes.filter((n) => !n.parent_id || !byId.has(n.parent_id)).forEach((r) => visit(r, false, false));

  const representative = new Map<string, string>();
  const rep = (id: string): string | undefined => {
    if (representative.has(id)) return representative.get(id);
    const n = byId.get(id);
    if (!n) return undefined;
    const r = visibleIds.has(id) ? id : n.parent_id ? rep(n.parent_id) : undefined;
    if (r) representative.set(id, r);
    return r;
  };
  nodes.forEach((n) => rep(n.id));

  const edges = new Map<string, MapEdge>();
  for (const l of links) {
    if (opts.types && !opts.types.has(l.type)) continue;
    const s = rep(l.source);
    const t = rep(l.target);
    if (!s || !t || s === t) continue;
    const key = `${s}→${t}`;
    const e = edges.get(key) ?? { key, source: s, target: t, weight: 0, types: [] };
    e.weight += 1;
    if (!e.types.includes(l.type)) e.types.push(l.type);
    edges.set(key, e);
  }

  const visible = nodes.filter((n) => visibleIds.has(n.id));
  const hierarchy = visible
    .filter((n) => n.parent_id && visibleIds.has(n.parent_id))
    .map((n) => ({ source: n.parent_id!, target: n.id }));

  return { visible, edges: [...edges.values()], hierarchy, representative };
}
