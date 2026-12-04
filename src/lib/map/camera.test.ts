import { describe, expect, it } from "vitest";
import { fitCamera, hitTest, ratioOf, toScreen, toWorld, wheelFactor, zoomAt } from "./camera";
import type { Scene, SceneNode } from "./physics";

const W = 400;
const H = 300;

describe("camera", () => {
  const cam = { cx: 50, cy: -20, k: 2.5 };
  it("round-trips screen and world points", () => {
    const [sx, sy] = toScreen(cam, 13, 7, W, H);
    const [x, y] = toWorld(cam, sx, sy, W, H);
    expect(x).toBeCloseTo(13);
    expect(y).toBeCloseTo(7);
  });
  it("fits all points into 90% of the smaller side", () => {
    const fit = fitCamera([{ x: -100, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 50 }], W, H);
    expect(fit.cx).toBeCloseTo(0);
    expect(fit.k).toBeCloseTo((0.9 * 300) / 200);
    expect(fitCamera([], W, H)).toEqual({ cx: 0, cy: 0, k: 1 });
  });
  it("zooms around the cursor and stays within limits", () => {
    const before = toWorld(cam, 100, 80, W, H);
    const z = zoomAt(cam, 100, 80, 2, W, H, 0.1, 100);
    const after = toWorld(z, 100, 80, W, H);
    expect(after[0]).toBeCloseTo(before[0]);
    expect(after[1]).toBeCloseTo(before[1]);
    expect(z.k).toBeCloseTo(5);
    expect(zoomAt(cam, 0, 0, 1000, W, H, 0.1, 10).k).toBe(10);
    expect(zoomAt(cam, 0, 0, 0.0001, W, H, 0.1, 10).k).toBe(0.1);
  });
  it("reaches concepts (ratio < 0.3) in three wheel steps", () => {
    const fit = fitCamera([{ x: -1000, y: -1000 }, { x: 1000, y: 1000 }], W, H);
    let c = fit;
    for (let i = 0; i < 3; i++) c = zoomAt(c, W / 2, H / 2, wheelFactor(-300), W, H, fit.k / 2, fit.k * 60);
    expect(ratioOf(c, fit)).toBeLessThan(0.3);
  });
});

describe("hitTest", () => {
  const sn = (id: string, particle: SceneNode["particle"], x: number, y: number, radius = 0): SceneNode => ({
    id, title: id, level: "concept", parent_id: null, x: null as never, y: null as never, pinned: false,
    ...{ x, y }, particle, field: "f", fieldIndex: 0, energy: 0.5, radius,
  });
  const scene: Scene = {
    depth: 2, regions: [], interactions: [], visibleCount: 2,
    nodes: [sn("h", "hadron", 0, 0, 100), sn("q", "quark", 30, 0)],
  };
  const cam = { cx: 0, cy: 0, k: 1 };
  it("picks a quark over the hadron around it", () => expect(hitTest(scene, cam, W / 2 + 32, H / 2 + 2, W, H)).toBe("q"));
  it("picks the hadron on empty space inside it", () => expect(hitTest(scene, cam, W / 2 - 50, H / 2 + 40, W, H)).toBe("h"));
  it("finds nothing outside", () => expect(hitTest(scene, cam, 5, 5, W, H)).toBeNull());
});
