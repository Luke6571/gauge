import { describe, expect, it } from "vitest";
import { direction, trace } from "./fieldlines";

const o = { start: 10, step: 4, max: 400, stop: 12, inside: (x: number, y: number) => Math.abs(x) < 900 && Math.abs(y) < 900 };

describe("field lines", () => {
  it("point away from a positive charge and towards a negative one", () => {
    expect(direction([{ x: 0, y: 0, q: 1 }], 50, 0)[0]).toBeCloseTo(1);
    expect(direction([{ x: 0, y: 0, q: -1 }], 50, 0)[0]).toBeCloseTo(-1);
  });
  it("run from one charge to its opposite", () => {
    const a = { x: -100, y: 0, q: 1 };
    const b = { x: 100, y: 0, q: -1 };
    expect(trace([a, b], a, 0.5, o).hit).toBe(b);
    expect(trace([a, b], b, Math.PI - 0.5, o).hit).toBe(a);
  });
  it("leave the page when nothing attracts them", () => {
    const a = { x: 0, y: 0, q: 1 };
    const { points, hit } = trace([a], a, 0, o);
    expect(hit).toBeNull();
    expect(points.at(-1)![0]).toBeGreaterThan(895);
  });
  it("stop where the field is nothing", () => expect(trace([{ x: 0, y: 0, q: 0 }], { x: 0, y: 0, q: 1 }, 0, o).points).toEqual([]));
});
