import type { Theme } from "@/lib/theme";

/** The front page's picture: one line of words comes in, meets another, and what flies off are notes, curling in a magnetic field. */

export const NOTES = [
  { t: "One idea leads to another", title: "" },
  {
    t: "Test yourself. Close the book and say what you remember. The effort of pulling an answer out is what makes it stick.",
    title: "Test yourself.",
    dir: -1,
    ang: -0.3,
    pa: 2.85,
    pd: 1,
    next: 2,
    k: 1,
  },
  {
    t: "Taste as you go. The one habit that improves everything. Find out how you’re doing while you can still fix it.",
    title: "Taste as you go.",
    dir: 1,
    ang: 0.28,
    pa: 1.3,
    pd: 1,
    next: 1,
    k: 2,
  },
  {
    t: "Explain it simply. Pretend you’re teaching a friend. Wherever you get stuck is what to study next.",
    title: "Explain it simply.",
    dir: -1,
    ang: -1.62,
    pa: 0.75,
    pd: 1,
    next: 1,
    k: 1,
  },
  {
    t: "Sleep. Your brain files away the day’s learning while you sleep. An early night often helps more than another hour of notes.",
    title: "Sleep.",
    dir: 1,
    ang: 1.75,
    pa: 2.05,
    pd: 1,
    next: 3,
    k: 3,
  },
] as { t: string; title: string; dir: number; ang: number; pa: number; pd: number; next: number; k: number }[];

const PALETTE: Record<Theme, { ink: string; c: string[] }> = {
  dark: { ink: "#F3F1EC", c: ["#F3F1EC", "#E9C97F", "#F6E6BC", "#D0AA60"] },
  light: { ink: "#1F2A44", c: ["#1F2A44", "#22508A", "#A0233A", "#31598C"] },
};

type Letter = { x: number; y: number; a: number; s: number };
type Ctx = CanvasRenderingContext2D;
type Track = { x: number; y: number; a: number; d: number; r: number; n: number; pts: number[] };
type Pal = (typeof PALETTE)[Theme];

const ease = (v: number) => {
  const x = Math.max(0, Math.min(1, v));
  return x * x * (3 - 2 * x);
};

export class Chamber {
  /** Which note is being read (0: none). */
  open = 0;
  /** Magnetic field, 100 is ordinary. */
  field = 100;
  theme: Theme = "dark";
  sign: HTMLElement | null = null;
  private B = 0.15;
  private m = NOTES.map(() => 0);
  private dim = 0;
  private hover = 0;
  private trail: Track[] = [];
  private w = new Map<string, number>();
  private gl: Letter[][] = [];
  private last: { x: number; y: number } | null = null;
  private raf = 0;
  private at = 0;
  private t0 = performance.now() + 250;
  private fontAt = 0;
  private off: HTMLCanvasElement | null = null;
  private filmKey = "";
  private bright = 1;
  private still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private ends: () => void;

  constructor(
    private el: HTMLCanvasElement,
    private serif: string,
    onOpen: (i: number) => void,
  ) {
    const move = (e: PointerEvent) => {
      const x = e.offsetX,
        y = e.offsetY;
      this.hover = this.open ? 0 : this.hit(x, y);
      el.style.cursor = this.hover ? "pointer" : "crosshair";
      const p = this.last;
      this.last = { x, y };
      if (p && !this.still && !this.open && Math.hypot(x - p.x, y - p.y) > 9 && this.trail.length < 28)
        this.trail.push({
          x,
          y,
          a: Math.atan2(y - p.y, x - p.x) + (Math.random() - 0.5) * 0.6,
          d: Math.random() < 0.5 ? -1 : 1,
          r: 14 + Math.random() * 60,
          n: 0,
          pts: [],
        });
    };
    const click = (e: MouseEvent) => onOpen(this.open ? 0 : this.hit(e.offsetX, e.offsetY));
    el.addEventListener("pointermove", move);
    el.addEventListener("click", click);
    const loop = (t: number) => {
      this.raf = requestAnimationFrame(loop);
      this.draw(t);
    };
    this.raf = requestAnimationFrame(loop);
    this.ends = () => {
      cancelAnimationFrame(this.raf);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("click", click);
    };
  }
  stop() {
    this.ends();
  }

  private hit(x: number, y: number) {
    let best = 26,
      who = 0;
    for (let i = 1; i < NOTES.length; i++)
      for (const g of this.gl[i] ?? []) {
        if (i === 3 && this.el.clientWidth < 700) break;
        const d = Math.hypot(g.x - x, g.y - y);
        if (d < best) {
          best = d;
          who = i;
        }
      }
    return who;
  }
  private width(c: Ctx, ch: string): number {
    let w = this.w.get(ch);
    if (w === undefined) {
      c.font = `100px ${this.serif}`;
      w = c.measureText(ch).width / 100;
      this.w.set(ch, w);
    }
    return w;
  }
  private walk(c: Ctx, text: string, x: number, y: number, a: number, size: (p: number) => number, kappa: (p: number) => number) {
    const out: Letter[] = [],
      n = text.length;
    for (let i = 0; i < n; i++) {
      const p = i / n,
        s = size(p),
        w = this.width(c, text[i]) * s * 1.015,
        k = kappa(p);
      a += (k * w) / 2;
      x += (Math.cos(a) * w) / 2;
      y += (Math.sin(a) * w) / 2;
      out.push({ x, y, a, s });
      x += (Math.cos(a) * w) / 2;
      y += (Math.sin(a) * w) / 2;
      a += (k * w) / 2;
    }
    return { letters: out, end: { x, y, a } };
  }
  private vertex(W: number, H: number) {
    return W < 700 ? { x: W * 0.72, y: H * 0.43, r: 46 } : { x: W * 0.6, y: H * 0.51, r: 66 };
  }
  private tracks(c: Ctx, W: number, H: number) {
    const B = this.B,
      phone = W < 700,
      u = Math.min(W / 1440, H / 900),
      V = this.vertex(W, H);
    let len = 0;
    for (const ch of NOTES[0].t) len += this.width(c, ch) * 1.015;
    const f = (phone ? W * 0.85 : W * 0.5) / len,
      a0 = phone ? 1.35 - 1.35 * B : -0.16 * B;
    const h = this.walk(
      c,
      NOTES[0].t,
      0,
      0,
      a0,
      () => f,
      () => ((phone ? 1.35 : 0.36) * B) / (f * len),
    );
    const gap = V.r + (phone ? 10 : 18),
      dx = V.x - Math.cos(h.end.a) * gap - h.end.x,
      dy = V.y - Math.sin(h.end.a) * gap - h.end.y;
    for (const g of h.letters) {
      g.x += dx;
      g.y += dy;
    }
    const gl = [h.letters];
    for (let i = 1; i < NOTES.length; i++) {
      const n = NOTES[i],
        f0 = phone ? 15 : 29 * u,
        f1 = phone ? 8 : 12 * u,
        R0 = phone ? 240 : 355 * u,
        R1 = phone ? 15 : 30 * u,
        ang = phone ? n.pa : n.ang,
        dir = phone ? n.pd : n.dir,
        d = V.r + (phone ? 6 : 14);
      gl.push(
        this.walk(
          c,
          n.t,
          V.x + Math.cos(ang) * d,
          V.y + Math.sin(ang) * d,
          ang,
          (p) => f0 + (f1 - f0) * Math.pow(p, 0.7),
          (p) => (dir * B) / (R1 + (R0 - R1) * Math.pow(1 - p, 2.1)),
        ).letters,
      );
    }
    return gl;
  }
  private page(c: Ctx, i: number, W: number, H: number) {
    const n = NOTES[i],
      cut = n.title.length,
      F = Math.min(76, W * 0.1),
      f = Math.min(36, W * 0.058),
      wide = Math.min(720, W * 0.82);
    const out: Letter[] = [],
      x0 = (W - wide) / 2;
    let x = x0,
      y = H * 0.32;
    for (let k = 0; k < cut; k++) {
      const w = this.width(c, n.t[k]) * F;
      out.push({ x: x + w / 2, y, a: 0, s: F });
      x += w;
    }
    x = x0;
    y += F * 1.15;
    for (let k = cut; k < n.t.length; k++) {
      const ch = n.t[k],
        w = this.width(c, ch) * f;
      if (ch === " ") {
        let e = n.t.indexOf(" ", k + 1);
        if (e < 0) e = n.t.length;
        let ww = w;
        for (let j = k + 1; j < e; j++) ww += this.width(c, n.t[j]) * f;
        if (k > cut && x + ww > x0 + wide) {
          x = x0;
          y += f * 1.45;
          out.push({ x, y, a: 0, s: f });
          continue;
        }
        if (k === cut) {
          out.push({ x, y, a: 0, s: f });
          continue;
        }
      }
      out.push({ x: x + w / 2, y, a: 0, s: f });
      x += w;
    }
    return out;
  }
  private dots(c: Ctx, W: number, H: number, pal: Pal, time: number) {
    let seed = 11;
    const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const V = this.vertex(W, H),
      n = W < 700 ? 70 : 150;
    for (let k = 0; k < n; k++) {
      const beam = k < n * 0.2,
        e = r(),
        d = r() < 0.5 ? -1 : 1;
      let x = V.x,
        y = V.y,
        a = r() * 6.283;
      if (beam) {
        x = -10;
        y = H * (0.03 + 0.94 * r());
        a = ((V.y - y) / W) * 0.12 + (r() - 0.5) * 0.02;
      }
      const R = beam ? 5200 : 26 + e * e * 900,
        L = beam ? W * 1.2 : 120 + e * Math.max(W, H) * 0.95,
        sh = beam ? ease(time / 1300) * L : ease((time - 1000) / 2200) * L;
      const hue = r();
      c.fillStyle = hue < 0.12 ? pal.c[1] : hue < 0.22 ? pal.c[2] : pal.ink;
      c.globalAlpha = beam ? 0.13 : 0.16 + r() * 0.36;
      const S = L,
        step = beam ? 4.5 : 2.6;
      for (let s = 0; s < S;) {
        const st = step * (0.45 + r()),
          j = r() - 0.5,
          z0 = r();
        s += st;
        a += (d * this.B * st) / (R * Math.pow(1 - Math.min(1, s / S), 1.35) + 5);
        x += Math.cos(a) * st;
        y += Math.sin(a) * st;
        if (s > sh || (x - V.x) * (x - V.x) + (y - V.y) * (y - V.y) < V.r * V.r) continue;
        const z = 0.7 + z0 * 1.0;
        c.fillRect(x + j * 1.1, y - j * 1.1, z, z);
      }
    }
    c.globalAlpha = 1;
  }
  private film(c: Ctx, W: number, H: number, pal: Pal, time: number, dpr: number) {
    const key = [W, H, dpr, pal.ink, this.B.toFixed(3), time > 3400 ? "x" : Math.round(time / 16)].join();
    if (key !== this.filmKey) {
      this.filmKey = key;
      const o = this.off || (this.off = document.createElement("canvas"));
      o.width = W * dpr;
      o.height = H * dpr;
      const k = o.getContext("2d");
      if (!k) return;
      k.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.dots(k, W, H, pal, time > 3400 ? 99999 : time);
    }
    c.globalAlpha = this.bright;
    if (this.off) c.drawImage(this.off, 0, 0, W, H);
    c.globalAlpha = 1;
  }
  private draw(t: number) {
    const el = this.el,
      W = el.clientWidth,
      H = el.clientHeight,
      dpr = Math.min(2, devicePixelRatio || 1);
    if (!W || !H) return;
    const c = el.getContext("2d");
    if (!c) return;
    if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) {
      el.width = Math.round(W * dpr);
      el.height = Math.round(H * dpr);
    }
    if (!this.fontAt || (t - this.fontAt > 1500 && t < 20000)) {
      this.w.clear();
      this.fontAt = t;
    }
    const pal = PALETTE[this.theme],
      open = this.open,
      time = this.still ? 99999 : t - this.t0;
    // By the clock, so a slow machine is no slower to open a note.
    const frames = Math.min(6, (t - this.at) / 16.7);
    this.at = t;
    this.B += (this.field / 100 - this.B) * (this.still ? 1 : 1 - 0.94 ** frames);
    this.dim += ((open ? 1 : 0) - this.dim) * (this.still ? 1 : 1 - 0.91 ** frames);
    this.bright = 1 - this.dim * 0.75;
    for (let i = 1; i < NOTES.length; i++) {
      const goal = open === i ? 1 : 0;
      this.m[i] += this.still ? goal - this.m[i] : Math.sign(goal - this.m[i]) * Math.min(0.017 * frames, Math.abs(goal - this.m[i]));
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    this.film(c, W, H, pal, time, dpr);
    const gl = (this.gl = this.tracks(c, W, H));
    if (this.sign) {
      const V = this.vertex(W, H),
        z = this.sign.style;
      z.left = V.x + "px";
      z.top = V.y + "px";
      z.width = z.height = V.r * 2 + "px";
      z.marginLeft = z.marginTop = -V.r + "px";
      z.fontSize = W < 700 ? "15px" : "18px";
    }
    if (this.hover) {
      const i = this.hover,
        j = NOTES[i].next;
      this.photon(c, gl[i], gl[j], pal, 18, 18);
    }
    c.textAlign = "center";
    c.textBaseline = "middle";
    for (let i = 0; i < NOTES.length; i++) {
      const n = NOTES[i],
        pg = this.m[i] > 0 ? this.page(c, i, W, H) : null,
        start = i ? 1150 : 0,
        rate = i ? 21 : 44;
      if (i === 3 && W < 700 && !pg) continue;
      c.fillStyle = pal.c[n.k || 0];
      for (let k = 0; k < n.t.length; k++) {
        const age = (time - start - k * rate) / 260;
        if (age <= 0) break;
        let { x, y, a, s } = gl[i][k];
        if (pg) {
          const q = ease(this.m[i] * 1.7 - (0.7 * k) / n.t.length),
            z = pg[k],
            b = Math.atan2(Math.sin(a), Math.cos(a));
          x += (z.x - x) * q;
          y += (z.y - y) * q;
          a = b * (1 - q);
          s += (z.s - s) * q;
        }
        const fade = i && this.m[i] > 0.01 ? 1 : 1 - this.dim * 0.96,
          hov = this.hover && this.hover !== i && i ? 0.35 : 1;
        c.globalAlpha = Math.min(1, age) * fade * hov;
        const co = Math.cos(a) * dpr,
          si = Math.sin(a) * dpr;
        c.setTransform(co, si, -si, co, x * dpr, y * dpr);
        c.font = (i && k < n.title.length ? "600 " : "") + Math.max(6, s).toFixed(1) + `px ${this.serif}`;
        c.fillText(n.t[k], 0, 0);
      }
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = pal.ink;
    this.trail = this.trail.filter((p) => p.n < 130);
    for (const p of this.trail) {
      p.n++;
      if (p.n < 60)
        for (let j = 0; j < 2; j++) {
          const st = 3;
          p.a += (p.d * this.B * st) / (p.r * (1 - p.n / 75) + 3);
          p.x += Math.cos(p.a) * st;
          p.y += Math.sin(p.a) * st;
          p.pts.push(p.x + Math.random() - 0.5, p.y + Math.random() - 0.5);
        }
      c.globalAlpha = Math.min(1, (130 - p.n) / 70) * 0.65 * this.bright;
      for (let j = 0; j < p.pts.length; j += 2) c.fillRect(p.pts[j], p.pts[j + 1], 1.5, 1.5);
    }
    c.globalAlpha = 1;
  }
  private photon(c: Ctx, A: Letter[], B: Letter[], pal: Pal, i: number, j: number) {
    const a = A[i],
      b = B[j];
    const L = Math.hypot(b.x - a.x, b.y - a.y),
      ux = (b.x - a.x) / L,
      uy = (b.y - a.y) / L;
    c.strokeStyle = pal.ink;
    c.lineWidth = 1.6;
    c.globalAlpha = 0.75 * (1 - this.dim);
    c.beginPath();
    for (let s = 12; s < L - 12; s += 1.5) {
      const p = 5 * Math.sin(s / 3.6),
        x = a.x + ux * s - uy * p,
        y = a.y + uy * s + ux * p;
      if (s === 12) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
  }
}
