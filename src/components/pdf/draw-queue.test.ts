import { describe, expect, it } from "vitest";
import { drawQueue, sharpness, zoomStep } from "./draw-queue";

describe("drawQueue", () => {
  it("draws in order, skips what was given up, and carries on after a failure", async () => {
    const seen: string[] = [];
    const add = drawQueue();
    const job = (name: string, fail = false) => async () => {
      await new Promise((r) => setTimeout(r, 1));
      seen.push(name);
      if (fail) throw new Error(name);
    };
    add(job("a", true));
    const drop = add(job("b"));
    add(job("c"));
    drop();
    await new Promise<void>((r) => add(async () => r()));
    expect(seen).toEqual(["a", "c"]);
  });
});

describe("sharpness and zoom", () => {
  it("is as sharp as the screen until the canvas would be too big", () => {
    expect(sharpness(900, 1270, 2)).toBe(2);
    const s = sharpness(3000, 4200, 2);
    expect(3000 * s * 4200 * s).toBeLessThanOrEqual(16_000_001);
  });
  it("steps through the zooms and stops at the ends", () => {
    expect(zoomStep(1, 1)).toBe(1.25);
    expect(zoomStep(1, -1)).toBe(0.75);
    expect(zoomStep(3, 1)).toBe(3);
    expect(zoomStep(0.5, -1)).toBe(0.5);
  });
});
