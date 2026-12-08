import { describe, expect, it } from "vitest";
import { makeWaves, Motion } from "./motion";
import type { Scene } from "./physics";

const waves = makeWaves([{ x: 0, y: 0, q: 1 }, { x: 900, y: 0, q: -1 }]);
const run = (m: Motion, s: number, k = 1) => {
  for (let i = 0; i < s * 30; i++) m.step(1 / 30, k);
};

describe("the map's motion", () => {
  it("starts still", () => expect(new Motion().move(300, 40, ...waves(300, 40))).toEqual([300, 40]));
  it("sways by only a few pixels, however far in", () => {
    for (const k of [0.3, 1, 8]) {
      const m = new Motion();
      run(m, 5, k);
      const [x, y] = m.move(300, 40, ...waves(300, 40));
      const px = Math.hypot(x - 300, y - 40) * k;
      expect(px).toBeGreaterThan(0);
      expect(px).toBeLessThan(14);
    }
  });
  it("sends a ring out, which passes and is gone", () => {
    const m = new Motion();
    m.ripple(0, 0, 1);
    run(m, 1);
    expect(m.move(208, 0, 0, 0, 0, 0)[0]).toBeGreaterThan(210);
    expect(m.move(600, 0, 0, 0, 0, 0)).toEqual([600, 0]);
    run(m, 3);
    expect(m.rippling).toBe(false);
  });
  it("moves particles, and leaves fields where they are", () => {
    const m = new Motion();
    run(m, 4);
    const node = (id: string, particle: string) => ({ id, particle, x: 300, y: 40 });
    const { nodes } = m.scene({ nodes: [node("F", "field"), node("H", "hadron")] } as unknown as Scene, waves);
    expect(nodes[0]).toMatchObject({ x: 300, y: 40 });
    expect(nodes[1].x).not.toBe(300);
  });
});
