/** Electric field lines between charges on a page: the pictures on the home page, the map and Review are all made of them. */

export type Charge = { x: number; y: number; q: number };
/** A point on a line, and which way the line runs there (radians). */
export type LinePoint = [x: number, y: number, angle: number];
export type FieldLine = { points: LinePoint[]; hit: Charge | null };

/** Which way the field points at (x, y), as a unit vector. */
export function direction(charges: Charge[], x: number, y: number): [number, number] {
  let a = 0;
  let b = 0;
  for (const c of charges) {
    const dx = x - c.x;
    const dy = y - c.y;
    const r = dx * dx + dy * dy + 1e-6;
    a += (c.q * dx) / r;
    b += (c.q * dy) / r;
  }
  const m = Math.hypot(a, b);
  return m > 1e-12 ? [a / m, b / m] : [0, 0];
}

/**
 * Follow the line that leaves `from` at angle `th` (walking against the field from a negative charge),
 * until it reaches another charge (`hit`), leaves the page or runs out of steps.
 */
export function trace(
  charges: Charge[],
  from: Charge,
  th: number,
  o: { start: number; step: number; max: number; stop: number; inside: (x: number, y: number) => boolean },
): FieldLine {
  const s = Math.sign(from.q) || 1;
  const points: LinePoint[] = [];
  let x = from.x + Math.cos(th) * o.start;
  let y = from.y + Math.sin(th) * o.start;
  // The same sum as direction(), written out: home follows hundreds of lines at once, and a new pair for every step is slow.
  let u = 0, v = 0;
  const look = (px: number, py: number) => {
    u = v = 0;
    for (let k = 0; k < charges.length; k++) {
      const c = charges[k];
      const dx = px - c.x, dy = py - c.y;
      const w = c.q / (dx * dx + dy * dy + 1e-6);
      u += w * dx;
      v += w * dy;
    }
    const m = Math.sqrt(u * u + v * v);
    if (m > 1e-12) {
      u /= m;
      v /= m;
    } else u = v = 0;
  };
  for (let i = 0; i < o.max; i++) {
    look(x, y);
    look(x + (u * s * o.step) / 2, y + (v * s * o.step) / 2);
    if (!u && !v) break;
    x += u * s * o.step;
    y += v * s * o.step;
    points.push([x, y, Math.atan2(v * s, u * s)]);
    if (!o.inside(x, y)) break;
    const hit = charges.find((c) => c !== from && (c.x - x) ** 2 + (c.y - y) ** 2 < o.stop * o.stop);
    if (hit) return { points, hit };
  }
  return { points, hit: null };
}
