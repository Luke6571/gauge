import { describe, expect, it } from "vitest";
import { gridLevels, rippleSources, warp } from "./vacuum";

describe("gridLevels", () => {
  it("is self-similar: zooming 4× gives the same picture one level finer", () => {
    const a = gridLevels(0.37);
    const b = gridLevels(0.37 * 4);
    expect(b.map((l) => l.alpha)).toEqual(a.map((l) => l.alpha));
    expect(b.map((l) => l.step * 4)).toEqual(a.map((l) => l.step));
  });
  it("draws at most four sizes, coarsest first, all visible", () => {
    for (const k of [0.01, 0.2, 1, 7.3, 60]) {
      const l = gridLevels(k);
      expect(l.length).toBeGreaterThan(0);
      expect(l.length).toBeLessThanOrEqual(4);
      expect(l.every((x) => x.alpha > 0.02 && x.alpha <= 1)).toBe(true);
      expect(l.map((x) => x.step)).toEqual([...l.map((x) => x.step)].sort((p, q) => q - p));
      expect(l.every((x) => Math.log2(x.step) % 2 === 0)).toBe(true);
    }
  });
});

describe("ripples", () => {
  const view = { w: 1000, h: 800 };
  it("uses at most 12 sources, the hovered page last", () => {
    const fields = Array.from({ length: 30 }, (_, i) => ({ x: (i * 37) % 1000, y: (i * 53) % 800, energy: 1 }));
    const s = rippleSources(fields, { x: 5, y: 5 }, view);
    expect(s).toHaveLength(12);
    expect(s.at(-1)).toMatchObject({ x: 5, y: 5, a: 16, lam: 13, dec: 60 });
  });
  it("ignores fields far off screen", () => {
    expect(rippleSources([{ x: 5000, y: 0, energy: 1 }], null, view)).toEqual([]);
  });
  it("scales a field's ripple by its energy", () => {
    expect(rippleSources([{ x: 10, y: 10, energy: 0.5 }], null, view)[0]).toMatchObject({ a: 14, lam: 22, dec: 105 });
  });
  it("leaves points alone with no sources, and barely moves them far away", () => {
    expect(warp(3, 4, [], 1)).toEqual([3, 4]);
    const [x, y] = warp(400, 0, [{ x: 0, y: 0, a: 28, lam: 22, dec: 105 }], 0.7);
    expect(Math.hypot(x - 400, y)).toBeLessThan(1);
  });
});

describe("ripple reach", () => {
  it("skips sources too far away to matter (beyond 5 decay lengths)", () => {
    expect(warp(600, 0, [{ x: 0, y: 0, a: 28, lam: 22, dec: 105 }], 0.7)).toEqual([600, 0]);
  });
});
