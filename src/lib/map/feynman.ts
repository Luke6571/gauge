import type { InteractionKind } from "./physics";

/** Feynman-diagram line styles: wavy photon, curly gluon, zig-zag (weak boson), straight scalar (Higgs, drawn dashed). */
export type Shape = "photon" | "gluon" | "zigzag" | "scalar";

export const SHAPE_OF: Record<InteractionKind, Shape> = { em: "photon", strong: "gluon", weak: "zigzag", higgs: "scalar" };

const PHOTON_AMP = 3.8;
const PHOTON_WAVE = 15;
const GLUON_LOOP = 4.2;
const GLUON_PITCH = 9;
const ZIG_STEP = 3;
const ZIG_AMP = 3;

/** Points (screen px) of a line of the given shape from (x1,y1) to (x2,y2), pulled in by `trim` at its start and `trimEnd` (the same unless given) at its end. */
export function feynPoints(shape: Shape, x1: number, y1: number, x2: number, y2: number, trim: number, trimEnd = trim): [number, number][] {
  const L = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / L;
  const uy = (y2 - y1) / L;
  const l = L - trim - trimEnd;
  if (l <= 2) return [[x1, y1], [x2, y2]];
  const sx = x1 + ux * trim;
  const sy = y1 + uy * trim;
  const P = (s: number, o: number): [number, number] => [sx + ux * s - uy * o, sy + uy * s + ux * o];
  const pts: [number, number][] = [P(0, 0)];
  if (shape === "photon") {
    for (let s = 1.5; s < l; s += 1.5) pts.push(P(s, PHOTON_AMP * Math.sin((2 * Math.PI * s) / PHOTON_WAVE) * Math.min(1, s / 5, (l - s) / 5)));
  } else if (shape === "gluon") {
    const loops = Math.max(2, Math.round(l / GLUON_PITCH));
    for (let i = 1; i < loops * 14; i++) {
      const th = (i / 14) * 2 * Math.PI;
      pts.push(P((th / (2 * Math.PI * loops)) * l - GLUON_LOOP * Math.sin(th), GLUON_LOOP * (1 - Math.cos(th))));
    }
  } else if (shape === "zigzag") {
    let k = 0;
    for (let s = ZIG_STEP; s < l; s += ZIG_STEP) pts.push(P(s, (k++ % 2 ? -1 : 1) * ZIG_AMP));
  }
  pts.push(P(l, 0));
  return pts;
}
