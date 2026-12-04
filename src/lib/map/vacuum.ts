/** The vacuum behind the map: a square grid at nested sizes (each 4× the next), bent by outgoing ripples. */

const FADE_IN = [10, 160] as const; // screen px between lines: invisible at 10, full at 160
const FADE_OUT = [640, 1280] as const; // and back to nothing between 640 and 1280

/** Grid sizes to draw at `pxPerUnit` zoom: steps are powers of 4 (world units), coarsest first. */
export function gridLevels(pxPerUnit: number): { step: number; alpha: number }[] {
  const out: { step: number; alpha: number }[] = [];
  let n = Math.ceil(Math.log(FADE_IN[0] / pxPerUnit) / Math.log(4));
  for (; 4 ** n * pxPerUnit < FADE_OUT[1]; n++) {
    const s = 4 ** n * pxPerUnit;
    const up = Math.min(1, Math.log(s / FADE_IN[0]) / Math.log(FADE_IN[1] / FADE_IN[0]));
    const down = s <= FADE_OUT[0] ? 1 : 1 - Math.log(s / FADE_OUT[0]) / Math.log(FADE_OUT[1] / FADE_OUT[0]);
    const alpha = Math.min(up, down);
    if (alpha > 0.02) out.push({ step: 4 ** n, alpha });
  }
  return out.reverse();
}

export type RippleSource = { x: number; y: number; a: number; lam: number; dec: number };

const MAX_SOURCES = 12;
const NEAR = 300;

/** Ripple sources in screen px: on-screen (or nearly) fields, nearest the centre first, then the hovered page. */
export function rippleSources(
  fields: { x: number; y: number; energy: number }[],
  hover: { x: number; y: number } | null,
  view: { w: number; h: number },
): RippleSource[] {
  const cx = view.w / 2;
  const cy = view.h / 2;
  const near = fields
    .filter((f) => f.x > -NEAR && f.x < view.w + NEAR && f.y > -NEAR && f.y < view.h + NEAR)
    .sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy))
    .slice(0, hover ? MAX_SOURCES - 1 : MAX_SOURCES)
    .map((f) => ({ x: f.x, y: f.y, a: 28 * f.energy, lam: 22, dec: 105 }));
  return hover ? [...near, { x: hover.x, y: hover.y, a: 16, lam: 13, dec: 60 }] : near;
}

/** Beyond this many decay lengths a ripple moves a point by under 1%: skipped (it is the costly part of each frame). */
const REACH = 5;

/** Where the screen point (x, y) is pushed to by the ripples at time `phase` (radians). */
export function warp(x: number, y: number, sources: RippleSource[], phase: number): [number, number] {
  let dx = 0;
  let dy = 0;
  for (const s of sources) {
    const r = Math.hypot(x - s.x, y - s.y) || 1;
    if (r > REACH * s.dec) continue;
    const amp = s.a * Math.sin(r / s.lam - phase) * Math.exp(-r / s.dec);
    dx += ((x - s.x) / r) * amp;
    dy += ((y - s.y) / r) * amp;
  }
  return [x + dx, y + dy];
}
