export type Box = { x: number; y: number; w: number; h: number };
type Dot = readonly [x: number, y: number];

export const overlaps = (a: Box, b: Box, gap = 0) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + gap && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + gap / 4;
export const dotsUnder = (b: Box, dots: readonly Dot[], r: number) => dots.filter(([x, y]) => Math.abs(x - b.x) < b.w / 2 + r && Math.abs(y - b.y) < b.h / 2 + r).length;

/**
 * Where a field's name goes when many fields share the map: beside the field, away from the middle of the map,
 * clear of the names already placed and of as many dots as it can be. `reach` is how far the field's own dots go.
 * Where that would run off the screen (a phone's is narrow), it slides back in.
 */
export function besideField(
  at: { x: number; y: number },
  middle: { x: number; y: number },
  reach: number,
  size: { w: number; h: number },
  placed: readonly Box[],
  dots: readonly Dot[],
  view: { w: number; top: number; bottom: number },
): Box {
  const L = Math.hypot(at.x - middle.x, at.y - middle.y);
  const [ux, uy] = L < 1 ? [0, 1] : [(at.x - middle.x) / L, (at.y - middle.y) / L];
  const side = ux < 0 ? -1 : 1;
  const [dx, dy] = [reach + size.w / 2, reach + size.h / 2];
  const row = size.h * 1.05;
  const spots: [number, number, number][] = [
    [ux * dx, uy * dy, 0],
    [side * dx, 0, 0.5],
    [0, (uy < 0 ? -1 : 1) * dy, 0.8],
    [0, (uy < 0 ? 1 : -1) * dy, 1.6],
    [-side * dx, 0, 2],
  ];
  for (const k of [1, -1, 2, -2, 3, -3]) spots.push([ux * dx, uy * dy + k * row, 1 + Math.abs(k) * 0.7], [side * dx, k * row, 1.2 + Math.abs(k) * 0.7]);
  let best: Box | null = null;
  let least = Infinity;
  const inside = (v: number, half: number, from: number, to: number) => (to - from < half * 2 ? (from + to) / 2 : Math.min(to - half, Math.max(from + half, v)));
  for (const [x, y, away] of spots) {
    const box = { x: inside(at.x + x, size.w / 2, 8, view.w - 8), y: inside(at.y + y, size.h / 2, view.top, view.bottom), ...size };
    const own = Math.abs(box.x - at.x) < size.w / 2 + reach * 0.6 && Math.abs(box.y - at.y) < size.h / 2 + reach * 0.6;
    const far = away + Math.hypot(box.x - at.x - x, box.y - at.y - y) / 80 + (own ? 5 : 0);
    const over = placed.filter((p) => overlaps(box, p, 10)).length;
    const out = box.x - box.w / 2 < 8 || box.x + box.w / 2 > view.w - 8 || box.y - box.h / 2 < view.top || box.y + box.h / 2 > view.bottom;
    const cost = far + dotsUnder(box, dots, 5) * 0.7 + over * 50 + (out ? 8 : 0);
    if (cost < least) [best, least] = [box, cost];
  }
  return best!;
}
