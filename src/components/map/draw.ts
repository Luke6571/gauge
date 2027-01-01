import { isBusy, lineTrim, restStrength, toScreen, type Camera } from "@/lib/map/camera";
import { feynPoints, SHAPE_OF } from "@/lib/map/feynman";
import type { Particle, Scene, SceneInteraction, SceneNode } from "@/lib/map/physics";
import { STEP, type MapLines } from "@/lib/map/lines";
import type { Motion } from "@/lib/map/motion";
import { besideField, dotsUnder, type Box } from "@/lib/map/names";
import { symbolText } from "@/lib/symbol";
import { fieldColour, type MapTokens, type Theme } from "@/lib/theme";

export type Look = { theme: Theme; tokens: MapTokens; fonts: { serif: string; sans: string; mono: string } };
export type DrawState = { focus: string | null; neighbours: Set<string> | null; /** The line under the pointer, by key. */ line: string | null; time: number };
export type View = { w: number; h: number; dpr: number };

const RING_CYCLE = 3.6; // s
const CULL = 200; // px beyond the view still drawn
const DIM = 0.25;
const DIM_LINE = 0.12;
const PLAIN = 200; // more lines than this rest as straight hairlines
const NAME = 38; // px, a field's name
const ROOM = 220; // px between fields for names at full size

type Ctx = CanvasRenderingContext2D;
type Pt = { sx: number; sy: number };

/** Draws one frame of the field map. */
export function drawScene(ctx: Ctx, scene: Scene, lines: MapLines, cam: Camera, view: View, look: Look, state: DrawState, motion: Motion): void {
  const { w, h } = view;
  const t = look.tokens;
  const col = (n: SceneNode) => fieldColour(n.fieldColour, n.fieldIndex, look.theme);
  const at = new Map<string, Pt & { n: SceneNode }>();
  for (const n of [...scene.regions, ...scene.nodes]) {
    const [sx, sy] = toScreen(cam, n.x, n.y, w, h);
    at.set(n.id, { sx, sy, n });
  }
  const onScreen = (p: Pt, pad = 0) => p.sx > -CULL - pad && p.sx < w + CULL + pad && p.sy > -CULL - pad && p.sy < h + CULL + pad;
  const dimmed = (id: string) => !!state.neighbours && !state.neighbours.has(id);
  /** Faded by its half-life, and dimmed when something else is in focus. */
  const bright = (n: SceneNode) => (dimmed(n.id) ? DIM : 1) * n.freshness;
  /** A particle's name with its symbol after it. */
  const label = (n: SceneNode) => (n.symbol ? `${n.title}  ${symbolText(n.symbol)}` : n.title);
  const font = (weight: number | string, size: number, family: string, italic = false) =>
    `${italic ? "italic " : ""}${weight} ${size}px ${family}`;

  ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, w, h);
  const colours = new Map([...scene.regions, ...scene.nodes].map((n) => [n.field, col(n)]));
  drawLines(ctx, lines, cam, view, colours, scene.depth, motion);
  const focusPt = state.focus ? at.get(state.focus) : undefined;
  const resolved = scene.depth >= 2;

  // ── Hadrons: a dotted bag; once its quarks show, gluons hold them
  for (const n of scene.nodes) {
    if (n.particle !== "hadron") continue;
    const p = at.get(n.id)!;
    const r = n.radius * cam.k;
    if (!onScreen(p, r)) continue;
    const c = col(n);
    ctx.globalAlpha = bright(n) * 0.85;
    ctx.strokeStyle = c;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([2, 5]);
    circle(ctx, p.sx, p.sy, r);
    ctx.stroke();
    ctx.setLineDash([]);
    if (resolved) continue;
    // Its quarks, folded inside, orbiting.
    for (let i = 0; r > 16 && i < n.children; i++) {
      const a = -Math.PI / 2 + (2 * Math.PI * i) / n.children + state.time * 0.3 * (i % 2 ? 1 : -1);
      circle(ctx, p.sx + r * Math.cos(a), p.sy + r * Math.sin(a), 2.6);
      ctx.fillStyle = c;
      ctx.fill();
    }
  }
  if (resolved) {
    for (const n of scene.nodes) {
      const hub = n.particle === "quark" ? at.get(n.parent_id ?? "") : undefined;
      const p = at.get(n.id)!;
      if (!hub || !onScreen(p) || Math.hypot(hub.sx - p.sx, hub.sy - p.sy) < 34) continue;
      ctx.globalAlpha = bright(n) * 0.45;
      ctx.strokeStyle = col(n);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      feynPoints("gluon", hub.sx, hub.sy, p.sx, p.sy, 14, 10).forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
  }

  // ── Interactions
  ctx.globalAlpha = 1;
  const busy = isBusy(scene);
  for (const i of scene.interactions) drawInteraction(ctx, i, at, cam, view, look, state, col, onScreen, busy ? scene.interactions.length : 0);

  // ── Ripple rings round the page under the pointer
  if (focusPt) {
    ctx.strokeStyle = col(focusPt.n);
    for (let k = 0; k < 3; k++) {
      const u = (state.time / RING_CYCLE + k / 3) % 1;
      ctx.globalAlpha = 1 - u;
      ctx.lineWidth = 1.3 - k * 0.25;
      circle(ctx, focusPt.sx, focusPt.sy, 20 * (0.35 + 6.65 * u));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // Names and dots are smaller where many fields share the view.
  const narrow = Math.max(0.5, Math.min(1, w / 1000));
  const homes = [...scene.regions, ...scene.nodes.filter((n) => n.particle === "field")].map((n) => at.get(n.id)!);
  const nearest = homes.map((a) => Math.min(...homes.map((b) => (a === b ? Infinity : Math.hypot(a.sx - b.sx, a.sy - b.sy)))));
  const spacing = homes.length > 1 ? nearest.sort((a, b) => a - b)[Math.floor(nearest.length / 2)] : Infinity;
  const small = Math.max(0.5, Math.min(1, spacing / (ROOM * narrow)));
  const nameSize = NAME * narrow * small;

  // ── At the Fields scale, what each field holds is only a dot
  const dot = (x: number, y: number, r: number, kind: Particle) => {
    ctx.fillStyle = t.bg;
    circle(ctx, x, y, r + 4 * (scene.depth ? 1 : small));
    ctx.fill();
    ctx.fillStyle = ctx.strokeStyle = t.ink;
    ctx.lineWidth = 1.6;
    circle(ctx, x, y, r);
    if (kind === "neutrino") ctx.stroke();
    else ctx.fill();
    if (kind === "lepton") {
      circle(ctx, x, y, r + 5);
      ctx.stroke();
    }
  };
  if (scene.depth === 0) {
    for (const c of lines.centres) {
      const [x, y] = toScreen(cam, ...(lines.waves ? motion.move(c.x, c.y, ...lines.waves(c.x, c.y)) : ([c.x, c.y] as const)), w, h);
      if (c.kind === "field" || at.has(c.id) || !onScreen({ sx: x, sy: y })) continue;
      ctx.globalAlpha = c.freshness * (state.neighbours && !state.neighbours.has(c.field) ? DIM : 1);
      dot(x, y, (c.kind === "lepton" ? 3.4 : 4.4) * small, c.kind);
    }
  }

  // ── Field names, under the particles once those show
  ctx.lineJoin = "round";
  ctx.textBaseline = "middle";
  const taken: [number, number, number][] = [];
  for (const r of scene.regions) {
    const p = at.get(r.id)!;
    if (!onScreen(p, r.radius * cam.k)) continue;
    ctx.globalAlpha = scene.depth === 1 ? 0.95 : 0.4;
    halo(ctx, label(r), p.sx, p.sy, font(400, nameSize, look.fonts.serif), t.ink, t.bg, 12);
    // Its hadrons' names keep off it.
    if (scene.depth === 1) for (const row of [-0.3, 0.3]) taken.push([p.sx, p.sy + row * nameSize, ctx.measureText(label(r)).width]);
  }
  const named: [number, number, number][] = [];
  // Where the dots rest, so a name doesn’t jump about as they sway.
  const held = lines.centres.filter((c) => c.kind !== "field").map((c) => ({ field: c.field, spot: toScreen(cam, c.x, c.y, w, h) }));
  const centres = held.map((c) => c.spot);
  const boxes: Box[] = [];
  const middle = { x: homes.reduce((s, p) => s + p.sx, 0) / homes.length, y: homes.reduce((s, p) => s + p.sy, 0) / homes.length };
  for (const n of scene.nodes) {
    if (n.particle !== "field") continue;
    const p = at.get(n.id)!;
    if (!onScreen(p)) continue;
    ctx.globalAlpha = bright(n);
    ctx.font = font(400, nameSize, look.fonts.serif);
    const wide = ctx.measureText(label(n)).width;
    if (small < 1) {
      const reach = Math.max(14, ...held.filter((c) => c.field === n.id).map(({ spot: [x, y] }) => Math.hypot(x - p.sx, y - p.sy))) + 12;
      const box = besideField({ x: p.sx, y: p.sy }, middle, reach, { w: wide, h: nameSize * 1.15 }, boxes, centres, { w, top: 8, bottom: h - 130 });
      boxes.push(box);
      halo(ctx, label(n), box.x, box.y, ctx.font, t.ink, t.bg, 8);
      continue;
    }
    // Names that would cover each other step apart.
    const dots = scene.depth === 0 ? centres.filter((c) => Math.abs(c[0] - p.sx) < wide / 2 + 8) : [];
    const free = (y: number) => !named.some(([x, ty, tw]) => Math.abs(x - p.sx) < (wide + tw) / 2 + 12 && Math.abs(ty - y) < 46 * narrow);
    // Away from the nearer edge first, so none ends up under the controls there.
    const way = (p.sy > h / 2 ? -48 : 48) * narrow;
    // Where it covers the fewest dots, without going far.
    const cost = (d: number, k: number) => k * 0.6 + (k > 1 ? 5 : 0) + dots.filter((c) => Math.abs(c[1] - p.sy - d) < 25 * narrow).length;
    const [y] = [0, 0.75, -0.75, 1, -1, 1.5, -1.5, 2, -2, 3]
      .map((k) => [p.sy + k * way, cost(k * way, Math.abs(k))])
      .filter(([at]) => free(at))
      .sort((a, b) => a[1] - b[1])[0] ?? [p.sy];
    named.push([p.sx, y, wide]);
    halo(ctx, label(n), p.sx, y, font(400, nameSize, look.fonts.serif), t.ink, t.bg, 14);
  }

  // ── Particles, then their names; a name that would cover another, or a quark's that would cover dots, is left out
  const rank: Record<Particle, number> = { field: 0, hadron: 1, lepton: 1, quark: 2, neutrino: 3 };
  const sizeOf = { field: 0, hadron: 6 + 1.5 * Math.min(2, scene.depth), lepton: 4 + 1.5 * Math.min(2, scene.depth), quark: 4.6, neutrino: 3.4 };
  const seen = scene.nodes
    .filter((n) => n.particle !== "field" && onScreen(at.get(n.id)!))
    .sort((a, b) => Number(b.id === state.focus) - Number(a.id === state.focus) || Number(dimmed(a.id)) - Number(dimmed(b.id)) || rank[a.particle] - rank[b.particle]);
  const spots = seen.map((n) => [at.get(n.id)!.sx, at.get(n.id)!.sy] as const);
  for (const n of seen) {
    const p = at.get(n.id)!;
    const R = sizeOf[n.particle];
    ctx.globalAlpha = bright(n);
    dot(p.sx, p.sy, R, n.particle);
    if (n.id === state.focus) {
      circle(ctx, p.sx, p.sy, R + 9);
      ctx.stroke();
    }
  }
  for (const n of seen) {
    const p = at.get(n.id)!;
    const R = sizeOf[n.particle];
    ctx.globalAlpha = bright(n);
    const size = rank[n.particle] === 1 ? 20 : n.particle === "quark" ? 17 : 15;
    const f = font(rank[n.particle] === 1 ? 600 : 400, size, look.fonts.serif, n.particle === "neutrino");
    ctx.font = f;
    const name = label(n);
    const wide = ctx.measureText(name).width;
    const off = R + (n.particle === "lepton" ? 6 : 1);
    const clear = ([x, y]: number[]) => dotsUnder({ x, y, w: wide, h: size }, spots, 3);
    const spot = [
      [p.sx, p.sy + off + size * 0.9],
      [p.sx, p.sy - off - size * 0.8],
      [p.sx + off + 10 + wide / 2, p.sy],
      [p.sx - off - 10 - wide / 2, p.sy],
    ]
      .filter(([x, y]) => !taken.some(([tx, ty, tw]) => Math.abs(x - tx) < (wide + tw) / 2 + 8 && Math.abs(y - ty) < 23))
      .sort((a, b) => clear(a) - clear(b))[0];
    if (!spot || (rank[n.particle] > 1 && n.id !== state.focus && clear(spot) > 0)) continue;
    taken.push([spot[0], spot[1], wide]);
    halo(ctx, name, spot[0], spot[1], f, rank[n.particle] === 1 ? t.ink : col(n), t.bg, 8);
  }
  ctx.textBaseline = "alphabetic";
  ctx.globalAlpha = 1;
}

const FLOW = 14; // px/s
/** The field lines, dotted; kept as a picture until they move or the view, the lines or the theme change. */
let kept: { key: string; lines: MapLines | null; canvas: HTMLCanvasElement } | null = null;
function drawLines(ctx: Ctx, lines: MapLines, cam: Camera, view: View, colours: Map<string, string>, depth: number, motion: Motion) {
  const { w, h, dpr } = view;
  const key = [motion.time, cam.cx, cam.cy, cam.k, w, h, dpr, depth, ...colours.values()].join();
  if (!kept || kept.key !== key || kept.lines !== lines) {
    const canvas = kept?.canvas ?? document.createElement("canvas");
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const c = canvas.getContext("2d");
    if (!c) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const near = Math.min(2, depth);
    c.lineCap = "round";
    c.lineWidth = 2 + 0.3 * near;
    c.setLineDash([0, 6 + 1.5 * near]);
    const reach = STEP * 15 * cam.k;
    const skip = Math.max(1, Math.floor(4 / (STEP * cam.k)));
    for (const p of lines.pieces) {
      const show = motion.fading(p.key, p.show);
      if (p.points.length < 2 || show < 0.03) continue;
      const [x, y] = toScreen(cam, p.points[0][0], p.points[0][1], w, h);
      if (x < -reach || y < -reach || x > w + reach || y > h + reach) continue;
      const glow = motion.rippling ? 1 + 1.6 * motion.glow(p.points[0][0], p.points[0][1], cam.k) : 1;
      const place = (i: number) => {
        const [a, b] = motion.move(p.points[i][0], p.points[i][1], p.push[i * 4], p.push[i * 4 + 1], p.push[i * 4 + 2], p.push[i * 4 + 3]);
        return toScreen(cam, a, b, w, h);
      };
      c.globalAlpha = show * Math.min(1, p.alpha * glow) * (p.own ? 0.5 + 0.2 * near : 0.9) * (depth > 1 ? 0.65 : 1);
      c.strokeStyle = colours.get(p.field) ?? "#888888";
      c.lineDashOffset = p.from * cam.k - p.flow * FLOW * motion.time;
      c.beginPath();
      c.moveTo(...place(0));
      const last = p.points.length - 1;
      for (let i = Math.min(skip, last); ; i = Math.min(i + skip, last)) {
        c.lineTo(...place(i));
        if (i === last) break;
      }
      c.stroke();
    }
    kept = { key, lines, canvas };
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(kept.canvas, 0, 0);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function drawInteraction(
  ctx: Ctx,
  i: SceneInteraction,
  at: Map<string, Pt & { n: SceneNode }>,
  cam: Camera,
  view: View,
  look: Look,
  state: DrawState,
  col: (n: SceneNode) => string,
  onScreen: (p: Pt, pad?: number) => boolean,
  /** How many lines share a busy map; 0 on a calm one. */
  crowd: number,
) {
  const a = at.get(i.source);
  const b = at.get(i.target);
  if (!a || !b) return;
  if (!onScreen(a) && !onScreen(b) && !crosses(a, b, view)) return;
  const touches = !!state.focus && (i.source === state.focus || i.target === state.focus);
  const picked = touches || i.key === state.line;
  // On a busy map, pointing at something leaves only its own lines.
  if (crowd && !picked && (state.focus || state.line)) return;
  const plain = !picked && crowd > PLAIN;
  const pts = plain
    ? [[a.sx, a.sy], [b.sx, b.sy]]
    : feynPoints(SHAPE_OF[i.kind], a.sx, a.sy, b.sx, b.sy, lineTrim(a.n, cam.k), lineTrim(b.n, cam.k));
  const focusNode = state.focus ? at.get(state.focus)?.n : undefined;
  let colour = i.kind === "strong" ? col(a.n) : look.tokens.ink;
  let alpha = i.kind === "strong" ? 0.8 : i.kind === "weak" ? 0.5 : 0.55;
  let width = i.kind === "strong" ? 1.2 : 1.3;
  // A busy map at rest only hints at its lines; pointing at something brings out its own.
  if (crowd && !picked) alpha *= 0.3;
  if (state.line) {
    if (i.key === state.line) {
      alpha = 1;
      width = 2.2;
    } else alpha = DIM_LINE;
  } else if (state.focus) {
    if (touches && focusNode) {
      colour = col(focusNode);
      alpha = 1;
      width = 1.8;
    } else alpha = DIM_LINE;
  }
  width += (crowd ? 0.4 : 0.9) * Math.min(3, i.weight - 1);
  if (crowd && !picked) {
    alpha *= 0.7 * restStrength(crowd);
    width = Math.min(width, 1.2);
  }
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.setLineDash(i.kind === "higgs" ? [6, 5] : []);
  ctx.beginPath();
  pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.setLineDash([]);
  if (i.weight > 1 && (!crowd || picked)) {
    const L = Math.hypot(b.sx - a.sx, b.sy - a.sy) || 1;
    const mx = (a.sx + b.sx) / 2 - ((b.sy - a.sy) / L) * 16;
    const my = (a.sy + b.sy) / 2 + ((b.sx - a.sx) / L) * 16;
    ctx.globalAlpha = Math.max(alpha, 0.3);
    ctx.beginPath();
    ctx.roundRect(mx - 13, my - 8, 26, 16, 8);
    ctx.fillStyle = look.tokens.bg;
    ctx.fill();
    ctx.strokeStyle = look.tokens.border;
    ctx.lineWidth = 1;
    ctx.stroke();
    text(ctx, `×${i.weight}`, mx, my + 3.5, `500 11px ${look.fonts.sans}`, look.tokens.ink, "center");
  }
  ctx.globalAlpha = 1;
}

/** Does the segment a–b pass through the view (rough: its bounding box overlaps)? */
const crosses = (a: Pt, b: Pt, v: View) =>
  Math.max(a.sx, b.sx) > 0 && Math.min(a.sx, b.sx) < v.w && Math.max(a.sy, b.sy) > 0 && Math.min(a.sy, b.sy) < v.h;

function circle(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
}

/** Words with a rim of the ground round them, so lines behind don't cross them. */
function halo(ctx: Ctx, s: string, x: number, y: number, f: string, colour: string, ground: string, rim: number) {
  ctx.font = f;
  ctx.textAlign = "center";
  ctx.strokeStyle = ground;
  ctx.lineWidth = rim;
  ctx.strokeText(s, x, y);
  ctx.fillStyle = colour;
  ctx.fillText(s, x, y);
}

function text(ctx: Ctx, s: string, x: number, y: number, f: string, colour: string, align: CanvasTextAlign) {
  ctx.font = f;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.fillText(s, x, y);
}
