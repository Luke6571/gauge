import { depthOf, type MapNode } from "./collapse";

/** Distance of a newly placed node from its parent, by its depth (fields spread widest). */
export const RADIUS = [1000, 250, 70, 20] as const;


/** Half-width (radians) of the fan a quark's neutrinos spread over. */
const FAN = 0.6;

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
    // Neutrinos (details of a quark) fan out on the side away from their hadron's centre.
    const parent = byId.get(parentKey);
    const hadron = parent?.level === "concept" ? byId.get(parent.parent_id ?? "") : undefined;
    const hub = hadron?.level === "topic" ? out.get(hadron.id) : undefined;
    const outward = hub ? Math.atan2(centre.y - hub.y, centre.x - hub.x) : null;
    const angle = (i: number) =>
      outward === null
        ? offset + (2 * Math.PI * i) / children.length
        : outward + (children.length === 1 ? 0 : -FAN + (2 * FAN * i) / (children.length - 1));
    const dist = outward === null ? r : RADIUS[3] + 6;
    children.forEach((c, i) => {
      const p =
        c.pinned && c.x !== null && c.y !== null
          ? { x: c.x, y: c.y }
          : { x: centre.x + dist * Math.cos(angle(i)), y: centre.y + dist * Math.sin(angle(i)) };
      out.set(c.id, p);
      place(kids.get(c.id) ?? [], p, depth + 1, c.id);
    });
  };
  place(kids.get(null) ?? [], { x: 0, y: 0 }, 0, "root");
  return out;
}

const USUAL_SPAN = 3000;
/** How much deeper than usual one has to zoom before things have room: 1 on a map of a few fields, less on a wide one. */
export function roomScale(points: Iterable<{ x: number; y: number }>): number {
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const { x, y } of points) [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
  const span = Math.max(x1 - x0, y1 - y0);
  return span > USUAL_SPAN ? USUAL_SPAN / span : 1;
}

/** Where every node goes: pinned positions are kept, the rest follow the nested layout. */
export function layoutGraph(nodes: MapNode[]): Map<string, { x: number; y: number }> {
  return seedPositions(nodes);
}

/** Each topic's hadron circle: wide enough to hold all its concepts (quarks) where they actually sit. */
export function hadronRadii(nodes: MapNode[], positions: Map<string, { x: number; y: number }>): Map<string, number> {
  const out = new Map<string, number>();
  for (const t of nodes) if (t.level === "topic") out.set(t.id, HADRON_MIN);
  for (const q of nodes) {
    if (q.level !== "concept" || !q.parent_id || !out.has(q.parent_id)) continue;
    const a = positions.get(q.id);
    const b = positions.get(q.parent_id);
    if (!a || !b) continue;
    out.set(q.parent_id, Math.max(out.get(q.parent_id)!, Math.hypot(a.x - b.x, a.y - b.y) + HADRON_MARGIN));
  }
  return out;
}

const HADRON_MIN = 60;
const HADRON_MARGIN = 28;

/** Positions after the particle list changed: what was shown stays put; newcomers go where they were made (if pinned) or where the layout puts them. */
export function mergePositions(prev: Map<string, { x: number; y: number }>, nodes: MapNode[]): Map<string, { x: number; y: number }> {
  const fresh = nodes.some((n) => !prev.has(n.id)) ? layoutGraph(nodes) : null;
  const next = new Map<string, { x: number; y: number }>();
  for (const n of nodes) {
    const was = prev.get(n.id);
    if (was) next.set(n.id, was);
    else if (n.pinned && n.x != null && n.y != null) next.set(n.id, { x: n.x, y: n.y });
    else next.set(n.id, fresh!.get(n.id)!);
  }
  return next;
}
