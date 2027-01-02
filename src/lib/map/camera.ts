import type { Scene, SceneInteraction, SceneNode } from "./physics";

/** Where the map looks: the world point at the screen's centre, and px per world unit. */
export type Camera = { cx: number; cy: number; k: number };

const MIN_SPAN = 200;

/** A camera that fits every point into 90% of the smaller side of a w×h view, between the `above` px kept for the top names and the `below` px that controls cover. */
export function fitCamera(points: { x: number; y: number }[], w: number, h: number, below = 0, above = 0): Camera {
  if (!points.length) return { cx: 0, cy: 0, k: 1 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = Math.max(MIN_SPAN, x1 - x0, y1 - y0);
  const k = (0.9 * Math.min(w, h - below - above)) / span;
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 + (below - above) / 2 / k, k };
}

export const toScreen = (c: Camera, x: number, y: number, w: number, h: number): [number, number] => [
  (x - c.cx) * c.k + w / 2,
  (y - c.cy) * c.k + h / 2,
];

export const toWorld = (c: Camera, sx: number, sy: number, w: number, h: number): [number, number] => [
  (sx - w / 2) / c.k + c.cx,
  (sy - h / 2) / c.k + c.cy,
];

/** Zoom by `factor` keeping the world point under (sx, sy) where it is; k stays within [kMin, kMax]. */
export function zoomAt(c: Camera, sx: number, sy: number, factor: number, w: number, h: number, kMin: number, kMax: number): Camera {
  const k = Math.min(kMax, Math.max(kMin, c.k * factor));
  const [x, y] = toWorld(c, sx, sy, w, h);
  return { k, cx: x - (sx - w / 2) / k, cy: y - (sy - h / 2) / k };
}

/** The camera's zoom as the old map measured it: 1 = whole map, smaller = zoomed in (feeds depthForRatio). */
export const ratioOf = (c: Camera, fit: Camera) => fit.k / c.k;

export const wheelFactor = (deltaY: number) => Math.exp(-deltaY * 0.0015);

const POINT_HIT = 10;
const CORE_HIT = 22;
const PRIORITY = { neutrino: 0, quark: 1, lepton: 1, field: 2, hadron: 3 } as const;

/** The page under the screen point (sx, sy), or null: small particles first, then field cores, then hadron circles. */
export function hitTest(scene: Scene, c: Camera, sx: number, sy: number, w: number, h: number): string | null {
  let best: { id: string; rank: number; d: number } | null = null;
  for (const n of scene.nodes) {
    const [x, y] = toScreen(c, n.x, n.y, w, h);
    const d = Math.hypot(sx - x, sy - y);
    const reach = n.particle === "hadron" ? n.radius * c.k : n.particle === "field" ? CORE_HIT : POINT_HIT;
    if (d > reach) continue;
    const rank = PRIORITY[n.particle];
    if (!best || rank < best.rank || (rank === best.rank && d < best.d)) best = { id: n.id, rank, d };
  }
  return best?.id ?? null;
}

/** How far (px) a line stops short of its particle's centre. */
export const lineTrim = (n: Pick<SceneNode, "particle" | "radius">, k: number) =>
  n.particle === "hadron" ? n.radius * k + 3 : n.particle === "field" ? 26 : n.particle === "lepton" ? 9 : n.particle === "quark" ? 6 : 4;

/** Beyond this many lines the map is busy: they rest faintly, and only those of what is pointed at stand out. */
const BUSY = 40;
export const isBusy = (scene: Scene) => scene.interactions.length > BUSY;
/** How strongly lines show at rest: 1 on a small map, less the more there are. */
export const restStrength = (count: number) => Math.min(1, Math.sqrt(BUSY / Math.max(1, count)));

/** The lines the pointer can pick out: all of them, or on a busy map only the selected particle's. */
export const linesToPoint = (scene: Scene, selected: string | null): Scene =>
  isBusy(scene) ? { ...scene, interactions: scene.interactions.filter((i) => i.source === selected || i.target === selected) } : scene;

const LINE_HIT = 8;

/** The interaction line under the screen point, nearest first, or null. Only the drawn part between its two particles counts. */
export function hitLine(scene: Scene, c: Camera, sx: number, sy: number, w: number, h: number): SceneInteraction | null {
  const byId = new Map(scene.nodes.map((n) => [n.id, n]));
  let best: SceneInteraction | null = null;
  let bestD = LINE_HIT;
  for (const i of scene.interactions) {
    const a = byId.get(i.source);
    const b = byId.get(i.target);
    if (!a || !b) continue;
    const [ax, ay] = toScreen(c, a.x, a.y, w, h);
    const [bx, by] = toScreen(c, b.x, b.y, w, h);
    const L = Math.hypot(bx - ax, by - ay) || 1;
    const along = ((sx - ax) * (bx - ax) + (sy - ay) * (by - ay)) / L;
    if (along < lineTrim(a, c.k) || along > L - lineTrim(b, c.k)) continue;
    const d = Math.abs((sx - ax) * (by - ay) - (sy - ay) * (bx - ax)) / L;
    if (d <= bestD) [best, bestD] = [i, d];
  }
  return best;
}
