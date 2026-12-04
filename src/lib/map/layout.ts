import { depthOf, type MapNode } from "./collapse";

/** Distance of a newly placed node from its parent, by its depth (fields spread widest). */
export const RADIUS = [1000, 250, 70, 20] as const;

const PALETTE = ["#2563eb", "#d97706", "#059669", "#db2777", "#7c3aed", "#0891b2", "#dc2626", "#65a30d", "#c026d3", "#475569"];
export const colourForField = (index: number) => PALETTE[index % PALETTE.length];

/** Stable pseudo-random angle from an id. */
function angleOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) / 2 ** 32) * Math.PI * 2;
}

/**
 * Nested layout: fields around the middle, each field's topics on a circle around it, each topic's concepts
 * around that, and so on. Circles grow when a parent has many children, so siblings never pile up.
 * Only nodes the user pinned (by dragging) keep their spot; everything else is placed fresh each time, so a new
 * page never lands on an old one. Children of a pinned node are placed around it.
 */
export function seedPositions(nodes: MapNode[]): Map<string, { x: number; y: number }> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const kids = new Map<string | null, MapNode[]>();
  for (const n of nodes) {
    const parent = n.parent_id && byId.has(n.parent_id) ? n.parent_id : null;
    kids.set(parent, [...(kids.get(parent) ?? []), n]);
  }
  for (const list of kids.values()) list.sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id));

  // How far a node's own little web reaches, and the circle its children sit on.
  const extent = new Map<string, number>();
  const ring = (children: MapNode[], depth: number) => {
    const widest = Math.max(...children.map((c) => reach(c)));
    return Math.max(RADIUS[Math.min(depth, 3)], (children.length * 2 * widest) / (2 * Math.PI));
  };
  const reach = (n: MapNode): number => {
    if (extent.has(n.id)) return extent.get(n.id)!;
    const children = kids.get(n.id) ?? [];
    const own = RADIUS[Math.min(depthOf(n), 3)] / 3;
    const r = children.length ? ring(children, depthOf(n) + 1) + Math.max(...children.map(reach)) : own;
    extent.set(n.id, r);
    return r;
  };

  const out = new Map<string, { x: number; y: number }>();
  const place = (children: MapNode[], centre: { x: number; y: number }, depth: number, parentKey: string) => {
    if (!children.length) return;
    const r = children.length === 1 && depth === 0 ? 0 : ring(children, depth);
    const offset = angleOf(parentKey);
    children.forEach((c, i) => {
      const p =
        c.pinned && c.x !== null && c.y !== null
          ? { x: c.x, y: c.y }
          : {
              x: centre.x + r * Math.cos(offset + (2 * Math.PI * i) / children.length),
              y: centre.y + r * Math.sin(offset + (2 * Math.PI * i) / children.length),
            };
      out.set(c.id, p);
      place(kids.get(c.id) ?? [], p, depth + 1, c.id);
    });
  };
  place(kids.get(null) ?? [], { x: 0, y: 0 }, 0, "root");
  return out;
}

/** Where every node goes: pinned positions are kept, the rest follow the nested layout. */
export function layoutGraph(nodes: MapNode[]): Map<string, { x: number; y: number }> {
  return seedPositions(nodes);
}
