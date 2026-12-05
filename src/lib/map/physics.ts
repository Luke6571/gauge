import { freshness } from "@/lib/halflife";
import { byOrder } from "@/lib/order";
import { interactionOf, kindOf, type InteractionKind } from "@/lib/particles";
import { collapseGraph, fieldOf, type Depth, type MapLink, type MapNode } from "./collapse";

/** What a page is on the field map: fields; topics are hadrons; concepts are quarks inside a topic or free leptons under a field; details are neutrinos. */
export type Particle = "field" | "hadron" | "quark" | "lepton" | "neutrino";
export type { InteractionKind };

export type SceneNode = MapNode & {
  particle: Particle;
  x: number;
  y: number;
  field: string;
  fieldIndex: number;
  /** The chosen colour of its field, or null for the palette colour at fieldIndex. */
  fieldColour: string | null;
  /** 0..1, how much the page holds (pages inside it). */
  energy: number;
  /** Pages directly inside (a hadron's quarks). */
  children: number;
  /** World units: a hadron's circle or a field's region; 0 for the rest. */
  radius: number;
  /** 0.4..1: how recently it was excited (half-life); fields are always 1. */
  freshness: number;
};
export type SceneInteraction = { key: string; source: string; target: string; kind: InteractionKind; weight: number };
export type Scene = { depth: Depth; regions: SceneNode[]; nodes: SceneNode[]; interactions: SceneInteraction[]; visibleCount: number };

export function particleOf(n: MapNode, byId: Map<string, MapNode>): Particle {
  return kindOf(n.level, byId.get(n.parent_id ?? "")?.level ?? null);
}

/** The interaction between two pages as they appear at the current scale. */
export function interactionKind(a: SceneNode, b: SceneNode): InteractionKind {
  return interactionOf({ kind: a.particle, parent_id: a.parent_id }, { kind: b.particle, parent_id: b.parent_id });
}

const REGION_MARGIN = 120;
const REGION_MIN = 300;
const HADRON_MIN = 60;

export function buildScene(input: {
  nodes: MapNode[];
  links: MapLink[];
  positions: Map<string, { x: number; y: number }>;
  radii: Map<string, number>;
  depth: Depth;
  expanded: Set<string>;
  fields: Set<string> | null;
  kinds: Set<InteractionKind> | null;
  now?: Date;
}): Scene {
  const { nodes, positions, depth } = input;
  const now = input.now ?? new Date();
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const field = fieldOf(nodes);
  const fieldIndex = new Map(
    nodes
      .filter((n) => n.level === "field")
      .sort((a, b) => byOrder(a, b) || a.id.localeCompare(b.id))
      .map((f, i) => [f.id, i]),
  );

  // Pages inside each page (walk up once per node).
  const inside = new Map<string, number>();
  for (const n of nodes) {
    const seen = new Set<string>();
    for (let p = byId.get(n.parent_id ?? ""); p && !seen.has(p.id); p = byId.get(p.parent_id ?? "")) {
      seen.add(p.id);
      inside.set(p.id, (inside.get(p.id) ?? 0) + 1);
    }
  }
  const most = Math.max(1, ...inside.values());
  const kids = new Map<string, number>();
  for (const n of nodes) if (n.parent_id) kids.set(n.parent_id, (kids.get(n.parent_id) ?? 0) + 1);

  const view = collapseGraph(nodes, input.links, { depth, expanded: input.expanded, fields: input.fields, types: null });
  const at = (id: string) => positions.get(id) ?? { x: 0, y: 0 };
  const toScene = (n: MapNode): SceneNode => {
    const particle = particleOf(n, byId);
    return {
      ...n,
      ...at(n.id),
      particle,
      field: field.get(n.id)!,
      fieldIndex: fieldIndex.get(field.get(n.id)!) ?? 0,
      fieldColour: byId.get(field.get(n.id)!)?.colour ?? null,
      energy: Math.log2(1 + (inside.get(n.id) ?? 0)) / Math.log2(1 + most),
      children: kids.get(n.id) ?? 0,
      radius: particle === "hadron" ? (input.radii.get(n.id) ?? HADRON_MIN) : 0,
      freshness: particle === "field" || !n.excited_at ? 1 : freshness(n.excited_at, now),
    };
  };

  const shown = view.visible.map(toScene);
  const regions = depth >= 1 ? shown.filter((n) => n.particle === "field") : [];
  for (const r of regions) {
    let far = 0;
    for (const n of view.visible) {
      if (n.id === r.id || field.get(n.id) !== r.id) continue;
      const p = at(n.id);
      far = Math.max(far, Math.hypot(p.x - r.x, p.y - r.y));
    }
    r.radius = Math.max(REGION_MIN, far + REGION_MARGIN);
  }
  const drawn = depth >= 1 ? shown.filter((n) => n.particle !== "field") : shown;
  const sceneById = new Map(drawn.map((n) => [n.id, n]));

  const merged = new Map<string, SceneInteraction>();
  const add = (s: string, t: string, weight: number) => {
    const a = sceneById.get(s);
    const b = sceneById.get(t);
    if (!a || !b || a.id === b.id) return;
    const [x, y] = [a.id, b.id].sort();
    const key = `${x}~${y}`;
    const e = merged.get(key);
    if (e) e.weight += weight;
    else merged.set(key, { key, source: a.id, target: b.id, kind: interactionKind(a, b), weight });
  };
  for (const e of view.edges) add(e.source, e.target, e.weight);
  // Every neutrino comes out of the particle it belongs to.
  for (const h of view.hierarchy) if (sceneById.get(h.target)?.particle === "neutrino") add(h.target, h.source, 1);

  const interactions = [...merged.values()].filter((i) => !input.kinds || input.kinds.has(i.kind));
  return { depth, regions, nodes: drawn, interactions, visibleCount: view.visible.length };
}

/** The focused page and what it touches on screen (partners, parent, children); null when it is not on the map at this scale. */
export function neighboursOf(scene: Scene, focus: string | null): Set<string> | null {
  if (!focus || !scene.nodes.some((n) => n.id === focus)) return null;
  const s = new Set([focus]);
  for (const i of scene.interactions) {
    if (i.source === focus) s.add(i.target);
    if (i.target === focus) s.add(i.source);
  }
  for (const n of scene.nodes) {
    if (n.parent_id === focus) s.add(n.id);
    if (n.id === focus && n.parent_id) s.add(n.parent_id);
  }
  return s;
}
