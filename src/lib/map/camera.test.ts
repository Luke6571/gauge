import { describe, expect, it } from "vitest";
import { fitCamera, hitLine, hitTest, isBusy, linesToPoint, ratioOf, restStrength, toScreen, toWorld, wheelFactor, zoomAt } from "./camera";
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
  it("keeps clear of the controls at the bottom", () => {
    const fit = fitCamera([{ x: 0, y: -50 }, { x: 0, y: 150 }], W, H, 100);
    expect(toScreen(fit, 0, 150, W, H)[1]).toBeCloseTo(190);
    expect(toScreen(fit, 0, -50, W, H)[1]).toBeCloseTo(10);
  });
  it("on a busy map, only the selected particle's lines can be pointed at", () => {
    const scene = (n: number) => ({ interactions: Array.from({ length: n }, (_, i) => ({ key: `${i}`, source: `s${i}`, target: "t", kind: "em", weight: 1 })) }) as unknown as Scene;
    expect(linesToPoint(scene(10), null).interactions).toHaveLength(10);
    expect(isBusy(scene(100))).toBe(true);
    expect(linesToPoint(scene(100), null).interactions).toHaveLength(0);
    expect(linesToPoint(scene(100), "s7").interactions.map((i) => i.key)).toEqual(["7"]);
    expect(restStrength(10)).toBe(1);
    expect(restStrength(1500)).toBeLessThan(0.2);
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
    id, title: id, level: "concept", parent_id: null, pinned: false, x, y, particle, field: "f", fieldIndex: 0, fieldColour: null, energy: 0.5, children: 0, radius, freshness: 1,
  });
  const scene: Scene = {
    depth: 2, regions: [], interactions: [], visibleCount: 2,
    nodes: [sn("h", "hadron", 0, 0, 100), sn("q", "quark", 30, 0)],
  };
  const cam = { cx: 0, cy: 0, k: 1 };
  it("picks a quark over the hadron around it", () => expect(hitTest(scene, cam, W / 2 + 32, H / 2 + 2, W, H)).toBe("q"));
  it("picks the hadron on empty space inside it", () => expect(hitTest(scene, cam, W / 2 - 50, H / 2 + 40, W, H)).toBe("h"));
  it("finds nothing outside", () => expect(hitTest(scene, cam, 5, 5, W, H)).toBeNull());

  it("finds the line under the pointer, but only between its particles", () => {
    const joined: Scene = {
      ...scene,
      nodes: [sn("a", "quark", -100, 0), sn("b", "quark", 100, 0)],
      interactions: [{ key: "a~b", source: "a", target: "b", kind: "strong", weight: 1 }],
    };
    const at = (x: number, y: number) => hitLine(joined, cam, W / 2 + x, H / 2 + y, W, H)?.key ?? null;
    expect(at(0, 5)).toBe("a~b");
    expect(at(0, 12)).toBeNull();
    expect(at(120, 0)).toBeNull();
    expect(at(-98, 0)).toBeNull();
  });
});
