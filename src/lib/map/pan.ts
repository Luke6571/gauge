/** Which way each arrow key looks, in screen directions. */
const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export const isArrow = (key: string) => key in ARROWS;

/** The direction of the arrow keys held together: a unit vector, or 0,0 when they cancel out. */
export function arrowDirection(held: Iterable<string>): [number, number] {
  let [x, y] = [0, 0];
  for (const k of held) {
    x += ARROWS[k]?.[0] ?? 0;
    y += ARROWS[k]?.[1] ?? 0;
  }
  const l = Math.hypot(x, y);
  return l ? [x / l, y / l] : [0, 0];
}
