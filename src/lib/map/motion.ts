import type { Scene } from "./physics";

/** How the map's fields move: slow waves roll out from each field, and rings spread from what is pointed at.
 *  Everything rides the same sheet, so field lines never cross and particles stay on theirs. World units. */

/** At a place, how far the waves push it: x by `s·cos − c·sin` of the beat, y likewise with `t` and `u`. */
export type Push = [s: number, t: number, c: number, u: number];
export type Waves = (x: number, y: number) => Push;

const CALM = 200; // a field's own middle hardly moves
const FADE = 475;
const WAVE = 0.0128; // radians per unit
const CELL = 50;
const BEAT = 0.9; // radians per second
const RING = { life: 3.2, speed: 200, width: 30, push: 13 }; // s, px/s, px, px

const smooth = (v: number) => {
  const x = Math.max(0, Math.min(1, v));
  return x * x * (3 - 2 * x);
};

/** The waves from these fields, worked out on a grid the first time each corner is asked for. */
export function makeWaves(fields: { x: number; y: number; q: number }[]): Waves {
  const corners = new Map<string, Push>();
  const corner = (i: number, j: number): Push => {
    const key = `${i},${j}`;
    let p = corners.get(key);
    if (p) return p;
    p = [0, 0, 0, 0];
    fields.forEach((f, n) => {
      const dx = i * CELL - f.x;
      const dy = j * CELL - f.y;
      const r = Math.hypot(dx, dy) || 1;
      const size = smooth(r / CALM) * Math.exp(-Math.max(0, r - CALM) / FADE) * Math.sign(f.q);
      if (Math.abs(size) < 0.002) return;
      const turn = r * WAVE + n * 1.7;
      const a = (-dy / r) * size;
      const b = (dx / r) * size;
      p![0] += a * Math.sin(turn);
      p![1] += b * Math.sin(turn);
      p![2] += a * Math.cos(turn);
      p![3] += b * Math.cos(turn);
    });
    corners.set(key, p);
    return p;
  };
  return (x, y) => {
    const i = Math.floor(x / CELL);
    const j = Math.floor(y / CELL);
    const fx = x / CELL - i;
    const fy = y / CELL - j;
    const [a, b, c, d] = [corner(i, j), corner(i + 1, j), corner(i, j + 1), corner(i + 1, j + 1)];
    return [0, 1, 2, 3].map((k) => (a[k] * (1 - fx) + b[k] * fx) * (1 - fy) + (c[k] * (1 - fx) + d[k] * fx) * fy) as Push;
  };
}

export class Motion {
  /** Seconds the fields have been moving. */
  time = 0;
  /** How much of the way something fading goes each frame; all of it while nothing moves. */
  fade = 1;
  private shown = new Map<string, number>();
  private rings: { x: number; y: number; born: number; strength: number; r: number; width: number; push: number }[] = [];
  private cos = 0;
  private sin = 0;

  /** How bright this is now, on its way to `to`. */
  fading(key: string, to: number) {
    const was = this.shown.get(key) ?? to;
    const now = Math.abs(to - was) < 0.02 ? to : was + (to - was) * this.fade;
    this.shown.set(key, now);
    return now;
  }
  /** Moves on by `dt` seconds, for a view at `k` pixels per unit. */
  step(dt: number, k: number) {
    this.time += dt;
    this.fade = 1 - Math.exp(-dt * 8);
    const sway = Math.min(15, 9 / k) * smooth(this.time / 2.5);
    this.cos = sway * Math.cos(this.time * BEAT);
    this.sin = sway * Math.sin(this.time * BEAT);
    this.rings = this.rings.filter((r) => this.time - r.born < RING.life);
    for (const r of this.rings) {
      const age = this.time - r.born;
      r.r = (8 + age * RING.speed) / k;
      r.width = RING.width / k;
      r.push = ((RING.push * r.strength) / k) * (1 - age / RING.life) ** 1.5;
    }
  }
  /** Starts a ring here. */
  ripple(x: number, y: number, strength: number) {
    this.rings = [...this.rings.slice(-2), { x, y, born: this.time, strength, r: 0, width: 1, push: 0 }];
  }
  get rippling() {
    return this.rings.length > 0;
  }
  /** Where something that rests at (x, y) is now. */
  move(x: number, y: number, s: number, t: number, c: number, u: number): [number, number] {
    let mx = x + s * this.cos - c * this.sin;
    let my = y + t * this.cos - u * this.sin;
    for (const r of this.rings) {
      const d = Math.hypot(x - r.x, y - r.y) || 1;
      const off = (d - r.r) / r.width;
      if (off > 2.4 || off < -2.4) continue;
      const m = (r.push * Math.exp(-off * off)) / d;
      mx += (x - r.x) * m;
      my += (y - r.y) * m;
    }
    return [mx, my];
  }
  /** How much brighter a ring makes this place, 0 to about 1. */
  glow(x: number, y: number, k: number) {
    let g = 0;
    for (const r of this.rings) {
      const off = (Math.hypot(x - r.x, y - r.y) - r.r) / r.width;
      g += (Math.exp(-off * off) * r.push * k) / RING.push;
    }
    return g;
  }
  /** The scene as it is now: particles ride the waves, while fields and their names hold still. */
  scene(scene: Scene, waves: Waves | undefined): Scene {
    if (!waves || !this.time) return scene;
    return {
      ...scene,
      nodes: scene.nodes.map((n) => {
        if (n.particle === "field") return n;
        const [x, y] = this.move(n.x, n.y, ...waves(n.x, n.y));
        return { ...n, x, y };
      }),
    };
  }
}
