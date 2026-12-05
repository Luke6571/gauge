import { toScreen, toWorld, type Camera } from "@/lib/map/camera";
import { feynPoints, SHAPE_OF } from "@/lib/map/feynman";
import { interactionKind, type Scene, type SceneInteraction, type SceneNode } from "@/lib/map/physics";
import { gridLevels, rippleSources, warp, type RippleSource } from "@/lib/map/vacuum";
import { symbolText } from "@/lib/symbol";
import { fieldColour, type MapTokens, type Theme } from "@/lib/theme";

export type Look = { theme: Theme; tokens: MapTokens; fonts: { serif: string; sans: string; mono: string } };
/** An interaction being drawn: from a particle to the pointer, or snapped to the particle under it. */
export type Pending = { from: string; sx: number; sy: number; to: string | null };
export type DrawState = { focus: string | null; neighbours: Set<string> | null; time: number; pending?: Pending | null };
export type View = { w: number; h: number; dpr: number };

const PHASE_SPEED = 3.7; // rad/s
const RING_CYCLE = 3.6; // s
const CULL = 200; // px beyond the view still drawn
const DIM = 0.25;
const DIM_LINE = 0.12;

type Ctx = CanvasRenderingContext2D;
type Pt = { sx: number; sy: number };

/** Draws one frame of the field map. */
export function drawScene(ctx: Ctx, scene: Scene, cam: Camera, view: View, look: Look, state: DrawState): void {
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
  ctx.fillStyle = t.bg;
  ctx.fillRect(0, 0, w, h);

  // ── The vacuum
  const fieldsForRipples = (scene.depth === 0 ? scene.nodes : scene.regions).map((n) => ({ ...at.get(n.id)!, energy: Math.max(0.4, n.energy) }));
  const focusPt = state.focus ? at.get(state.focus) : undefined;
  const sources = rippleSources(
    fieldsForRipples.map((f) => ({ x: f.sx, y: f.sy, energy: f.energy })),
    focusPt ? { x: focusPt.sx, y: focusPt.sy } : null,
    view,
  );
  drawVacuum(ctx, cam, view, t.lattice, sources, state.time * PHASE_SPEED);

  // ── Field regions (Hadrons scale and finer) or field cores (Fields scale)
  for (const r of scene.regions) {
    const p = at.get(r.id)!;
    const rad = r.radius * cam.k * (1 + 0.03 * Math.sin(state.time * 0.8));
    if (!onScreen(p, rad)) continue;
    glow(ctx, p.sx, p.sy, rad, col(r), 0.3);
  }
  if (scene.depth === 0) {
    for (const n of scene.nodes) {
      const p = at.get(n.id)!;
      if (!onScreen(p, 200)) continue;
      ctx.globalAlpha = bright(n);
      glow(ctx, p.sx, p.sy, (90 + 110 * n.energy) * (1 + 0.04 * Math.sin(state.time * 0.8)), col(n), 0.55);
    }
  }

  // ── Hadron bodies
  const resolved = scene.depth >= 2;
  for (const n of scene.nodes) {
    if (n.particle !== "hadron") continue;
    const p = at.get(n.id)!;
    const r = n.radius * cam.k;
    if (!onScreen(p, r)) continue;
    const c = col(n);
    ctx.globalAlpha = bright(n);
    circle(ctx, p.sx, p.sy, r);
    ctx.fillStyle = withAlpha(c, resolved ? 0.05 : 0.13);
    ctx.fill();
    if (resolved) {
      ctx.save();
      ctx.shadowColor = c;
      ctx.shadowBlur = 14;
      ctx.strokeStyle = withAlpha(c, 0.35);
      ctx.lineWidth = 5;
      circle(ctx, p.sx, p.sy, r);
      ctx.stroke();
      ctx.restore();
      ctx.setLineDash([2, 5]);
      ctx.strokeStyle = withAlpha(c, 0.6);
      ctx.lineWidth = 1;
    } else {
      ctx.strokeStyle = withAlpha(c, 0.9);
      ctx.lineWidth = 1.6;
    }
    circle(ctx, p.sx, p.sy, r);
    ctx.stroke();
    ctx.setLineDash([]);
    if (!resolved) {
      // Its quarks, folded inside, orbiting.
      for (let i = 0; i < n.children; i++) {
        const a = -Math.PI / 2 + (2 * Math.PI * i) / n.children + state.time * 0.3 * (i % 2 ? 1 : -1);
        circle(ctx, p.sx + 0.68 * r * Math.cos(a), p.sy + 0.68 * r * Math.sin(a), 2.6);
        ctx.fillStyle = c;
        ctx.fill();
      }
    }
  }

  // ── Interactions
  ctx.globalAlpha = 1;
  for (const i of scene.interactions) drawInteraction(ctx, i, at, cam, view, look, state, col, onScreen);
  if (state.pending) drawPending(ctx, state.pending, at, col);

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

  // ── Particles and their labels
  for (const n of scene.nodes) {
    const p = at.get(n.id)!;
    if (!onScreen(p) || n.particle === "hadron" || n.particle === "field") continue;
    const c = col(n);
    ctx.globalAlpha = bright(n);
    if (n.particle === "neutrino") {
      circle(ctx, p.sx, p.sy, 2.6);
      ctx.fillStyle = t.bg;
      ctx.fill();
      ctx.strokeStyle = c;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      text(ctx, label(n), p.sx + 7, p.sy + 4, font(400, 11.5, look.fonts.serif, true), t.muted, "left");
    } else if (n.particle === "lepton") {
      circle(ctx, p.sx, p.sy, 12);
      ctx.fillStyle = withAlpha(c, 0.1);
      ctx.fill();
      circle(ctx, p.sx, p.sy, 7.5);
      ctx.strokeStyle = c;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      circle(ctx, p.sx, p.sy, 4);
      ctx.fillStyle = c;
      ctx.fill();
      text(ctx, label(n), p.sx + 16, p.sy + 4, font(500, 12, look.fonts.sans), t.ink, "left");
    } else {
      circle(ctx, p.sx, p.sy, 3.8);
      ctx.fillStyle = c;
      ctx.fill();
      const hub = at.get(n.parent_id ?? "");
      const a = hub ? Math.atan2(p.sy - hub.sy, p.sx - hub.sx) : 0;
      const cx = Math.cos(a);
      const align: CanvasTextAlign = cx > 0.3 ? "left" : cx < -0.3 ? "right" : "center";
      const tx = align === "left" ? p.sx + 9 : align === "right" ? p.sx - 9 : p.sx;
      const ty = align !== "center" ? p.sy + 4 : Math.sin(a) < 0 ? p.sy - 10 : p.sy + 18;
      text(ctx, label(n), tx, ty, font(500, 11, look.fonts.sans), t.ink, align);
    }
  }

  // ── Hadron names (on top of everything inside them)
  for (const n of scene.nodes) {
    if (n.particle !== "hadron") continue;
    const p = at.get(n.id)!;
    const r = n.radius * cam.k;
    if (!onScreen(p, r)) continue;
    ctx.globalAlpha = bright(n);
    if (resolved) {
      text(ctx, label(n), p.sx - r * 0.72, p.sy - r * 0.72 - 4, font(600, 14, look.fonts.serif), col(n), "right");
    } else {
      text(ctx, label(n), p.sx, p.sy + 4, font(600, 16, look.fonts.serif), t.ink, "center");
      if (r > 40) text(ctx, `${n.children} ${n.children === 1 ? "quark" : "quarks"}`, p.sx, p.sy + 20, font(400, 10, look.fonts.mono), t.muted, "center");
    }
  }

  // ── Field names
  ctx.globalAlpha = 1;
  for (const r of scene.regions) {
    const p = at.get(r.id)!;
    if (!onScreen(p, r.radius * cam.k)) continue;
    ctx.globalAlpha = 0.85;
    text(ctx, label(r), p.sx, p.sy + 8, font(600, 26, look.fonts.serif), col(r), "center");
  }
  if (scene.depth === 0) {
    for (const n of scene.nodes) {
      const p = at.get(n.id)!;
      if (!onScreen(p)) continue;
      ctx.globalAlpha = bright(n);
      circle(ctx, p.sx, p.sy, 15);
      ctx.fillStyle = col(n);
      ctx.fill();
      circle(ctx, p.sx, p.sy, 22);
      ctx.strokeStyle = withAlpha(col(n), 0.5);
      ctx.lineWidth = 1;
      ctx.stroke();
      text(ctx, label(n), p.sx, p.sy + 50, font(600, 24, look.fonts.serif), t.ink, "center");
    }
  }
  ctx.globalAlpha = 1;
}

function drawVacuum(ctx: Ctx, cam: Camera, view: View, colour: string, sources: RippleSource[], phase: number) {
  const { w, h } = view;
  const [x0, y0] = toWorld(cam, -40, -40, w, h);
  const [x1, y1] = toWorld(cam, w + 40, h + 40, w, h);
  const levels = gridLevels(cam.k);
  ctx.strokeStyle = colour;
  levels.forEach((lv, li) => {
    const coarser = li > 0 ? levels[li - 1].step : 0;
    const sample = li === levels.length - 1 ? 18 : 9;
    // Faint levels are drawn straight: bending them costs the most and shows the least.
    const bend = lv.alpha >= 0.3 ? sources : [];
    ctx.globalAlpha = lv.alpha;
    ctx.lineWidth = li === levels.length - 1 && levels.length > 2 ? 0.7 : 1;
    ctx.beginPath();
    const line = (fx: (s: number) => [number, number], len: number) => {
      for (let s = -40; s <= len + 40; s += sample) {
        const [px, py] = fx(s);
        const [qx, qy] = bend.length ? warp(px, py, bend, phase) : [px, py];
        if (s === -40) ctx.moveTo(qx, qy);
        else ctx.lineTo(qx, qy);
      }
    };
    for (let gx = Math.ceil(x0 / lv.step) * lv.step; gx <= x1; gx += lv.step) {
      if (coarser && Math.abs(gx % coarser) < 1e-6) continue;
      const sx = (gx - cam.cx) * cam.k + w / 2;
      line((s) => [sx, s], h);
    }
    for (let gy = Math.ceil(y0 / lv.step) * lv.step; gy <= y1; gy += lv.step) {
      if (coarser && Math.abs(gy % coarser) < 1e-6) continue;
      const sy = (gy - cam.cy) * cam.k + h / 2;
      line((s) => [s, sy], w);
    }
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
}

/** The line being drawn by Shift-drag: dashed to the pointer, or the real kind's line once over a particle. */
function drawPending(ctx: Ctx, p: Pending, at: Map<string, Pt & { n: SceneNode }>, col: (n: SceneNode) => string) {
  const a = at.get(p.from);
  if (!a) return;
  const b = p.to ? at.get(p.to) : undefined;
  ctx.globalAlpha = 1;
  ctx.strokeStyle = col(a.n);
  ctx.lineWidth = 1.8;
  ctx.lineJoin = "round";
  if (b) {
    const kind = interactionKind(a.n, b.n);
    ctx.setLineDash(kind === "higgs" ? [6, 5] : []);
    ctx.beginPath();
    feynPoints(SHAPE_OF[kind], a.sx, a.sy, b.sx, b.sy, 8).forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    circle(ctx, b.sx, b.sy, 14);
    ctx.stroke();
  } else {
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(p.sx, p.sy);
    ctx.stroke();
  }
  ctx.setLineDash([]);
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
) {
  const a = at.get(i.source);
  const b = at.get(i.target);
  if (!a || !b) return;
  if (!onScreen(a) && !onScreen(b) && !crosses(a, b, view)) return;
  const trim = (n: SceneNode) =>
    n.particle === "hadron" ? n.radius * cam.k + 3 : n.particle === "field" ? 26 : n.particle === "lepton" ? 9 : n.particle === "quark" ? 6 : 4;
  const pts = feynPoints(SHAPE_OF[i.kind], a.sx, a.sy, b.sx, b.sy, Math.max(trim(a.n), trim(b.n)));
  const touches = !!state.focus && (i.source === state.focus || i.target === state.focus);
  const focusNode = state.focus ? at.get(state.focus)?.n : undefined;
  let colour = i.kind === "strong" ? col(a.n) : look.tokens.ink;
  let alpha = i.kind === "strong" ? 0.8 : i.kind === "weak" ? 0.5 : 0.55;
  let width = i.kind === "strong" ? 1.2 : 1.3;
  if (state.focus) {
    if (touches && focusNode) {
      colour = col(focusNode);
      alpha = 1;
      width = 1.8;
    } else alpha = DIM_LINE;
  }
  width += 0.9 * Math.min(3, i.weight - 1);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.setLineDash(i.kind === "higgs" ? [6, 5] : []);
  ctx.beginPath();
  pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.setLineDash([]);
  if (i.weight > 1) {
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
    text(ctx, `×${i.weight}`, mx, my + 3.5, `500 10px ${look.fonts.mono}`, look.tokens.ink, "center");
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

function glow(ctx: Ctx, x: number, y: number, r: number, colour: string, strength: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(1, r));
  g.addColorStop(0, withAlpha(colour, strength));
  g.addColorStop(0.35, withAlpha(colour, strength * 0.3));
  g.addColorStop(1, withAlpha(colour, 0));
  ctx.fillStyle = g;
  circle(ctx, x, y, r);
  ctx.fill();
}

function text(ctx: Ctx, s: string, x: number, y: number, f: string, colour: string, align: CanvasTextAlign) {
  ctx.font = f;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.fillText(s, x, y);
}

/** "#rrggbb" + alpha → rgba(). */
export function withAlpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
