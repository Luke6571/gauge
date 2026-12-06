import { describe, expect, it } from "vitest";
import { feynPoints, SHAPE_OF, type Shape } from "./feynman";

const shapes: Shape[] = ["photon", "gluon", "zigzag", "scalar"];
// Offset of a point from the line (0,0)→(200,0) is just its y; progress along it is its x.

describe("feynPoints", () => {
  it.each(shapes)("%s starts and ends at the trimmed endpoints", (shape) => {
    const pts = feynPoints(shape, 0, 0, 200, 0, 10);
    expect(pts[0][0]).toBeCloseTo(10, 0);
    expect(Math.abs(pts[0][1])).toBeLessThan(0.5);
    expect(pts.at(-1)![0]).toBeCloseTo(190, 0);
    expect(Math.abs(pts.at(-1)![1])).toBeLessThan(0.5);
  });
  it("keeps the photon's wave within 4.3 px", () => {
    const ys = feynPoints("photon", 0, 0, 200, 0, 0).map((p) => Math.abs(p[1]));
    expect(Math.max(...ys)).toBeLessThanOrEqual(4.3);
    expect(Math.max(...ys)).toBeGreaterThan(3.5);
  });
  it("curls the gluon back on itself", () => {
    const pts = feynPoints("gluon", 0, 0, 200, 0, 0);
    expect(pts.some((p, i) => i > 0 && p[0] < pts[i - 1][0])).toBe(true);
  });
  it("zig-zags from side to side", () => {
    const ys = feynPoints("zigzag", 0, 0, 200, 0, 0).slice(1, -1).map((p) => Math.sign(p[1]));
    expect(ys.every((s, i) => i === 0 || s === -ys[i - 1])).toBe(true);
  });
  it("draws a line shorter than its trims as two points", () => {
    expect(feynPoints("photon", 0, 0, 10, 0, 8)).toHaveLength(2);
  });
  it("maps interactions to shapes", () =>
    expect(SHAPE_OF).toEqual({ em: "photon", strong: "gluon", weak: "zigzag", higgs: "scalar" }));
});

describe("ends of different sizes", () => {
  for (const shape of ["photon", "gluon", "zigzag", "scalar"] as const)
    it(`${shape}: stops at each particle's own edge`, () => {
      const pts = feynPoints(shape, 0, 0, 500, 0, 200, 6); // a big hadron on the left, a quark on the right
      expect(pts[0]).toEqual([200, 0]);
      expect(pts.at(-1)![0]).toBeCloseTo(494);
      expect(pts.at(-1)![1]).toBeCloseTo(0);
    });
});
