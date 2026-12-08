import { trace, type Charge } from "@/lib/fieldlines";

const ease = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};

/** Review's picture: the words and their target as two opposite charges, and the wavy line Claude would draw between them. */
export class Dipole {
  private c: CanvasRenderingContext2D | null;
  private raf = 0;
  private began = 0;
  private reply: { yes: boolean; at: number } | null = null;
  private still: boolean;
  private dots: { key: string; list: [number, number, number, number][] } = { key: "", list: [] };

  constructor(
    private el: HTMLCanvasElement,
    private box: HTMLElement,
    private colours: [string, string],
    private ink: string,
    /** The target doesn't exist yet. */
    private fresh: boolean,
  ) {
    this.c = el.getContext("2d");
    this.still = !!matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  }

  show() {
    this.began = performance.now();
    this.reply = null;
    this.draw();
  }
  answer(yes: boolean) {
    this.reply = { yes, at: performance.now() };
    this.draw();
  }
  stop() {
    cancelAnimationFrame(this.raf);
  }

  draw() {
    cancelAnimationFrame(this.raf);
    const now = performance.now();
    this.frame(now);
    const moving = !this.still && (now - this.began < 1200 || (this.reply && now - this.reply.at < 1100));
    if (moving) this.raf = requestAnimationFrame(() => this.draw());
  }

  private frame(now: number) {
    const { c, el } = this;
    const W = el.clientWidth;
    const H = el.clientHeight;
    const phrase = this.box.querySelector("[data-phrase]");
    const target = this.box.querySelector("[data-target]");
    if (!c || !W || !phrase || !target) return;
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) {
      el.width = Math.round(W * dpr);
      el.height = Math.round(H * dpr);
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    const o = el.getBoundingClientRect();
    const a = [...phrase.getClientRects()].at(-1);
    const b = target.getBoundingClientRect();
    if (!a) return;
    const x1 = a.right - o.left;
    const y1 = a.bottom - o.top + 8;
    const x2 = b.left - o.left - 30;
    const y2 = (b.top + b.bottom) / 2 - o.top;

    const { reply } = this;
    const act = reply ? (this.still ? 1 : Math.min(1, (now - reply.at) / 950)) : 0;
    const yes = !!reply?.yes;
    const no = !!reply && !reply.yes;
    const grow = this.still ? 1 : ease((now - this.began) / 1100);
    const alive = no ? 1 - ease(act * 1.2) : 1;

    this.work(o, x1, y1, x2, y2, W, H);
    for (const [x, y, end, alpha] of this.dots.list) {
      c.globalAlpha = Math.min(1, alpha * grow * alive * (yes ? 1.5 : 1));
      c.fillStyle = this.colours[end];
      c.beginPath();
      c.arc(x, y, 1.2, 0, 7);
      c.fill();
    }

    // The line: a curve from the words down to the target, waved.
    const under = x2 < x1 + 60;
    const [cx1, cy1] = under ? [x1, y1 + 60] : [x1 + (x2 - x1) * 0.15, y1 + (y2 - y1) * 0.95 + 70];
    const [cx2, cy2] = under ? [x2 - 6, y1 + 10] : [x2 - Math.max(80, (x2 - x1) * 0.45), y2 + 30];
    const N = 1200;
    const curve: [number, number, number][] = [];
    let len = 0, px = x1, py = y1;
    for (let k = 0; k <= N; k++) {
      const t = k / N, u = 1 - t;
      const x = u * u * u * x1 + 3 * u * u * t * cx1 + 3 * u * t * t * cx2 + t * t * t * x2;
      const y = u * u * u * y1 + 3 * u * u * t * cy1 + 3 * u * t * t * cy2 + t * t * t * y2;
      len += Math.hypot(x - px, y - py);
      curve.push([x, y, len]);
      px = x;
      py = y;
    }
    const amp = no ? 9 * (1 - act) : 9;
    const drop = no ? act * act * 260 : 0;
    const line = curve.slice(1, -1).map(([x, y, s], i): [number, number, number] => {
      const dx = curve[i + 2][0] - curve[i][0], dy = curve[i + 2][1] - curve[i][1];
      const L = Math.hypot(dx, dy) || 1;
      const w = amp * Math.sin(s / 7) * Math.max(0, Math.min(1, s / 40, (len - s) / 30));
      return [x - (dy / L) * w, y + (dx / L) * w + drop * (0.4 + 0.6 * Math.sin((s / len) * Math.PI)), s];
    });
    c.globalAlpha = alive;
    c.fillStyle = this.ink;
    let gone = 0, last = -9;
    line.forEach(([x, y, s], i) => {
      if (i) gone += Math.hypot(x - line[i - 1][0], y - line[i - 1][1]);
      if (s > grow * len || gone - last < 6.5) return;
      last = gone;
      c.beginPath();
      c.arc(x, y, 1.6, 0, 7);
      c.fill();
    });
    c.strokeStyle = c.fillStyle = this.colours[1];
    if (yes) {
      c.lineWidth = 3.5;
      c.lineJoin = "round";
      c.beginPath();
      const upTo = line.filter(([, , s]) => s <= ease(act * 1.25) * len);
      upTo.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
    }
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(x2, y2, 9, 0, 7);
    if (this.fresh && !(yes && act > 0.75)) {
      c.setLineDash([3, 4]);
      c.stroke();
      c.setLineDash([]);
    } else c.fill();
    c.globalAlpha = 1;
  }

  /** The field between the two, dotted, clear of every word on the page. */
  private work(o: DOMRect, x1: number, y1: number, x2: number, y2: number, W: number, H: number) {
    const key = [x1, y1, x2, y2, W, H].map(Math.round).join();
    if (key === this.dots.key) return;
    const screen = this.el.parentElement?.closest("main") ?? this.box;
    const clear = [...screen.querySelectorAll("[data-text]")].map((t) => {
      const range = document.createRange();
      range.selectNodeContents(t);
      const r = range.getBoundingClientRect();
      return [r.left - o.left - 14, r.top - o.top - 12, r.right - o.left + 14, r.bottom - o.top + 12];
    });
    const a: Charge = { x: x1, y: y1, q: 1 };
    const b: Charge = { x: x2, y: y2, q: -1 };
    const inside = (x: number, y: number) => x > -10 && y > -10 && x < W + 10 && y < H + 10;
    const list: [number, number, number, number][] = [];
    for (const from of [a, b]) {
      for (let i = 0; i < 36; i++) {
        const l = trace([a, b], from, ((i + 0.5) * Math.PI) / 18, { start: 14, step: 4, max: 520, stop: 16, inside });
        if (from === b && l.hit) continue; // drawn from its other end
        l.points.forEach(([x, y], k) => {
          if (k % 2 || clear.some((r) => x > r[0] && x < r[2] && y > r[1] && y < r[3])) return;
          const A = Math.hypot(x - x1, y - y1), B = Math.hypot(x - x2, y - y2);
          list.push([x, y, A < B ? 0 : 1, Math.max(0.12, 0.7 - Math.min(A, B) / 560)]);
        });
      }
    }
    this.dots = { key, list };
  }
}
