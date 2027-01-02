import { describe, expect, it } from "vitest";
import { besideField, dotsUnder, overlaps, type Box } from "./names";

const view = { w: 1400, top: 8, bottom: 700 };

describe("besideField", () => {
  it("puts the names of a ring of many fields outside it, none over another", () => {
    const middle = { x: 700, y: 350 };
    const placed: Box[] = [];
    for (let i = 0; i < 19; i++) {
      const a = (2 * Math.PI * i) / 19;
      const at = { x: middle.x + 260 * Math.cos(a), y: middle.y + 260 * Math.sin(a) };
      const box = besideField(at, middle, 30, { w: 180, h: 22 }, placed, [], view);
      expect(placed.some((p) => overlaps(p, box))).toBe(false);
      expect(box.x - box.w / 2).toBeGreaterThan(0);
      expect(box.x + box.w / 2).toBeLessThan(view.w);
      placed.push(box);
    }
  });
  it("goes to the outer side when nothing is in the way", () => {
    const size = { w: 100, h: 20 };
    expect(besideField({ x: 900, y: 350 }, { x: 700, y: 350 }, 20, size, [], [], view)).toMatchObject({ x: 970, y: 350 });
    expect(besideField({ x: 500, y: 350 }, { x: 700, y: 350 }, 20, size, [], [], view)).toMatchObject({ x: 430, y: 350 });
  });
  it("keeps every name of a phone's map on the screen, none over another or over its own field", () => {
    const phone = { w: 375, top: 8, bottom: 620 };
    const middle = { x: 187, y: 330 };
    const placed: Box[] = [];
    for (let i = 0; i < 20; i++) {
      const a = (2 * Math.PI * i) / 20;
      const at = { x: middle.x + 155 * Math.cos(a), y: middle.y + 165 * Math.sin(a) };
      const size = { w: 70 + (i % 4) * 25, h: 13 };
      const box = besideField(at, middle, 20, size, placed, [], phone);
      expect(placed.some((p) => overlaps(p, box))).toBe(false);
      expect(box.x - box.w / 2).toBeGreaterThanOrEqual(8);
      expect(box.x + box.w / 2).toBeLessThanOrEqual(phone.w - 8);
      expect(overlaps(box, { ...at, w: 16, h: 16 })).toBe(false);
      placed.push(box);
    }
  });
  it("counts the dots a name would cover", () => {
    expect(dotsUnder({ x: 0, y: 0, w: 40, h: 10 }, [[0, 0], [22, 0], [40, 0]], 3)).toBe(2);
  });
});
