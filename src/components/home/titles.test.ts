import { describe, expect, it } from "vitest";
import type { LinePoint } from "@/lib/fieldlines";
import { Cells, letters, setAlong, type Item } from "./titles";

const item = (title: string, kind: Item["kind"] = "hadron"): Item => ({ id: title, title, kind, old: false });
const line = (way: 1 | -1, n = 100): LinePoint[] => Array.from({ length: n }, (_, i) => [way * i * 4, 0, way > 0 ? 0 : Math.PI]);
const read = (gs: { ch: string; x: number }[]) => [...gs].sort((a, b) => a.x - b.x).map((g) => g.ch).join("").trim();

describe("setAlong", () => {
  const run = letters([item("Waves"), item("Light", "quark")], 16, () => 0.5);
  it("reads left to right whichever way the line runs", () => {
    expect(read(setAlong(line(1), 2, run, 4)!)).toBe("Waves Light");
    expect(read(setAlong(line(-1), 2, run, 4)!)).toBe("Light Waves");
    expect(setAlong(line(-1), 2, run, 4)!.every((g) => Math.cos(g.angle) > 0.99)).toBe(true);
  });
  it("keeps the letters in order, each as far on as its width", () => {
    const g = setAlong(line(1), 0, run, 4)!;
    for (let i = 1; i < g.length; i++) expect(g[i].x - g[i - 1].x).toBeCloseTo((g[i].width + g[i - 1].width) / 2, 5);
  });
  it("gives up at the first letter that is refused", () => {
    let asked = 0;
    expect(setAlong(line(1), 0, run, 4, () => ++asked < 3)).toBeNull();
    expect(asked).toBe(3);
  });
});

describe("Cells", () => {
  it("finds what is near, across cells and below zero, and forgets what is removed", () => {
    const c = new Cells(32);
    c.add(-3, -3);
    c.add(4, 1);
    c.add(200, 200);
    expect(c.near(0, 0).sort((a, b) => a - b)).toEqual([17, 18]);
    c.remove(4, 1);
    expect(c.near(0, 0)).toEqual([18]);
  });
});
