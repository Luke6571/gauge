import Graph from "graphology";
import forceAtlas2 from "graphology-layout-forceatlas2";
import { depthOf, type MapLink, type MapNode } from "./collapse";

/** Distance of a newly placed node from its parent, by its depth (fields spread widest). */
export const RADIUS = [300, 90, 30, 10] as const;

const PALETTE = ["#2563eb", "#d97706", "#059669", "#db2777", "#7c3aed", "#0891b2", "#dc2626", "#65a30d", "#c026d3", "#475569"];
export const colourForField = (index: number) => PALETTE[index % PALETTE.length];

/** Stable pseudo-random angle from an id. */
function angleOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) / 2 ** 32) * Math.PI * 2;
}

/** Saved positions stay; new nodes go on a circle around their parent (fields around the origin). */
export function seedPositions(nodes: MapNode[]): Map<string, { x: number; y: number }> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out = new Map<string, { x: number; y: number }>();
  const place = (n: MapNode, seen = new Set<string>()): { x: number; y: number } => {
    const done = out.get(n.id);
    if (done) return done;
    let p: { x: number; y: number };
    if (n.x !== null && n.y !== null) p = { x: n.x, y: n.y };
    else {
      seen.add(n.id);
      const parent = n.parent_id ? byId.get(n.parent_id) : undefined;
      const origin = parent && !seen.has(parent.id) ? place(parent, seen) : { x: 0, y: 0 };
      const r = RADIUS[depthOf(n)];
      const a = angleOf(n.id);
      p = { x: origin.x + r * Math.cos(a), y: origin.y + r * Math.sin(a) };
    }
    out.set(n.id, p);
    return p;
  };
  nodes.forEach((n) => place(n));
  return out;
}

/** Seed, then let ForceAtlas2 untangle the new nodes; saved and pinned nodes never move. */
export function layoutGraph(nodes: MapNode[], links: MapLink[]): Map<string, { x: number; y: number }> {
  const seeded = seedPositions(nodes);
  const g = new Graph({ multi: false, type: "undirected" });
  for (const n of nodes) {
    const fixed = n.pinned || (n.x !== null && n.y !== null);
    g.addNode(n.id, { ...seeded.get(n.id)!, fixed });
  }
  const addEdge = (a: string, b: string) => {
    if (a !== b && g.hasNode(a) && g.hasNode(b) && !g.hasEdge(a, b)) g.addEdge(a, b);
  };
  nodes.forEach((n) => n.parent_id && addEdge(n.parent_id, n.id));
  links.forEach((l) => addEdge(l.source, l.target));
  if (nodes.some((n) => !(n.pinned || (n.x !== null && n.y !== null))) && g.order > 1) {
    forceAtlas2.assign(g, { iterations: 150, settings: { ...forceAtlas2.inferSettings(g), gravity: 0.5 } });
  }
  const out = new Map<string, { x: number; y: number }>();
  g.forEachNode((id, a) => out.set(id, { x: a.x, y: a.y }));
  return out;
}
