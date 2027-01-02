"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { FieldCard } from "@/lib/fields";
import { trace, type Charge, type LinePoint } from "@/lib/fieldlines";
import { fieldColour } from "@/lib/theme";
import { useTheme } from "../use-theme";
import { Cells, letters, setAlong, type Glyph, type Item } from "./titles";

const STEP = 4;
const ANGLES = 40;
/** Where fields were dragged to: { id: [x, y] }, as parts of the picture's width and height. */
const PLACES = "gauge:universe";

type Spot = Charge & { id: string; w: number; h: number; col: string };
type Placed = Glyph & { field: number };
type Dot = [x: number, y: number, field: number, alpha: number, far: number];

function readPlaces(): Record<string, [number, number]> {
  try {
    return JSON.parse(localStorage.getItem(PLACES) ?? "{}");
  } catch {
    return {};
  }
}

/** How tall a row of 1, 2 or 3 fields is; the same as in .gauge-universe. Three side by side have less room across, so more down. */
const ROW = [0, 300, 356, 470];

/** Rows and columns for n fields on a picture this wide. */
function grid(n: number, width: number) {
  const cols = width < 620 || n < 2 ? 1 : n > 4 && width > 1000 ? 3 : 2;
  return { cols, rows: Math.ceil(n / cols) };
}

/** Where the nth field starts out, as parts of the width and height, and the sign of its charge: neighbours are opposite. */
function home(i: number, n: number, width: number, height: number): [number, number, number] {
  const { cols, rows } = grid(n, width);
  const r = Math.floor(i / cols);
  const c = i % cols;
  const inRow = r === rows - 1 ? n - r * cols : cols;
  const sway = cols === 1 ? (n === 1 ? 0 : r % 2 ? 0.1 : -0.1) : (r % 2 ? 1 : -1) * 0.012;
  const top = 80 / height;
  return [(c + 0.5) / inRow + sway + (cols === 2 && inRow === 2 ? (c ? -0.02 : 0.02) : 0), top + (1 - top) * ((r + 0.5) / rows) + (c % 2 ? -0.02 : 0.02), (r + c) % 2 ? -1.1 : 1.2];
}

/** The fields as charges, the lines between them, and what each holds written along its lines. Fields can be dragged about. */
export function Universe({ fields, children }: { fields: FieldCard[]; children: ReactNode }) {
  const theme = useTheme();
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const head = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current!;
    const cv = canvas.current!;
    const c = cv.getContext("2d");
    if (!c) return;
    const names = [...el.querySelectorAll<HTMLElement>("[data-field]")];
    const colours = fields.map((f, i) => fieldColour(f.colour, i, theme));
    const css = getComputedStyle(el);
    const ink = css.getPropertyValue("--ink").trim();
    const serif = getComputedStyle(head.current!.querySelector("h1")!).fontFamily;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const places = readPlaces();
    const groups: Item[][][] = fields.map((f) => f.kids.slice(0, 16).map((k) => [k, ...k.quarks.slice(0, 6).map((q) => ({ ...q, kind: "quark" as const }))]));
    const parent = new Map(fields.flatMap((f) => f.kids.flatMap((k) => [[k.id, f.id], ...k.quarks.map((q) => [q.id, k.id])] as [string, string][])));

    let W = 0, H = 0, dpr = 1, size = 16, shown = 0, raf = 0;
    let spots: Spot[] = [];
    let glyphs: Placed[] = [];
    let dots: Dot[] = [];
    let chosen = new Map<string, { th: number; keep: number }>(); // which way each title leaves its field, and how much of it is written
    let hover = "";
    const widths = new Map<string, number>();
    const measure = (ch: string, b: boolean) => {
      const key = (b ? "b" : "r") + ch;
      let w = widths.get(key);
      if (w === undefined) {
        c.font = `${b ? "600 " : ""}100px ${serif}`;
        widths.set(key, (w = c.measureText(ch).width / 100));
      }
      return w;
    };
    const inside = (x: number, y: number) => x > -80 && y > -60 && x < W + 80 && y < H + 60;
    const clear = (s: Spot, x: number, y: number) => Math.abs(x - s.x) > s.w / 2 + 14 || Math.abs(y - s.y) > s.h / 2 + 4;
    const free = (x: number, y: number) => spots.every((s) => clear(s, x, y));
    const line = (s: Spot, th: number) => trace(spots, s, th, { start: 26, step: STEP, max: 420, stop: 24, inside });

    function place() {
      spots = fields.map((f, i) => {
        const [hx, hy, q] = home(i, fields.length, W, H);
        const [x, y] = (W >= 620 && places[f.id]) || [hx, hy];
        const el = names[i];
        const w = el.offsetWidth, h = el.offsetHeight;
        const px = Math.max(w / 2 + 12, Math.min(W - w / 2 - 12, x * W));
        const py = Math.max(h / 2 + 8, Math.min(H - h / 2 - 8, y * H));
        el.style.left = `${px}px`;
        el.style.top = `${py}px`;
        return { id: f.id, x: px, y: py, q, w, h, col: colours[i] };
      });
    }

    /** The part of a line that words can stand on. */
    function stretch(points: LinePoint[], s: Spot): { points: LinePoint[]; from: number } | null {
      const from = points.findIndex(([x, y]) => clear(s, x, y));
      if (from < 0) return null;
      // The line ends at the edge, or where another field's name begins, with room for the letters themselves.
      const met = points.findIndex(([x, y], i) => i > from && (x < 12 || x > W - 12 || y < 12 || y > H - 12 || spots.some((o) => o !== s && Math.abs(x - o.x) < o.w / 2 + size && Math.abs(y - o.y) < o.h / 2 + size * 0.7)));
      return { points: met < 0 ? points : points.slice(0, met), from: from + 3 };
    }

    /** Pick, for each title, the way out of its field that keeps it on the page, level and clear of the others. */
    function plan() {
      chosen = new Map();
      const taken = new Cells(32);
      const headBox = head.current!.getBoundingClientRect();
      const hw = head.current!.offsetLeft + headBox.width + 8, hh = headBox.height + 20;
      const lines = spots.map((s) => Array.from({ length: ANGLES }, (_, i) => stretch(line(s, (i * 2 * Math.PI) / ANGLES).points, s)));
      const jobs = groups.flatMap((g, f) => g.map((group) => ({ f, group }))).sort((a, b) => b.group.length - a.group.length);
      const written = new Map<string, Glyph[]>();
      let touching = new Set<string>();
      const near: number[] = [];
      const choose = (f: number, group: Item[]) => {
        let best: Glyph[] | null = null;
        let least = 2400;
        let way = 0, kept = 0, met = false;
        const runs = group.map((_, k) => letters(group.slice(0, k + 1), size, measure));
        for (let i = 0; i < ANGLES; i++) {
          const on = lines[f][i];
          if (!on) continue;
          const room = (on.points.length - 1 - on.from) * STEP;
          // As many of the group as fit. Where that runs into another title, leaving out its last quarks may be enough.
          for (let k = runs.findLastIndex((r) => r.width <= room); k >= 0; k--) {
            let cost = (group.length - 1 - k) * 30;
            let touch = false;
            let last = NaN;
            const set = setAlong(on.points, on.from, runs[k], STEP, (g) => {
              if (Math.cos(g.angle - last) < 0.93) cost += 1500; // a corner in the middle of a title
              last = g.angle;
              if (g.x < 24 || g.x > W - 24) cost += 170;
              if (g.y < 20 || g.y > H - 18) cost += 170;
              if (g.x < hw && g.y < hh) cost += 900; // never behind the heading
              const level = Math.cos(g.angle);
              cost += level < -0.1 ? 14 : (1 - Math.abs(level)) * 4;
              if (!free(g.x, g.y)) cost += 420; // nor through a field's name
              for (const d of taken.near(g.x, g.y, near)) {
                cost += d < 196 ? 900 : d < 625 ? 300 : d < 900 ? 12 : 0;
                touch ||= d < 625;
              }
              return cost < least;
            });
            if (set) {
              least = cost;
              best = set;
              way = i;
              kept = k + 1;
              met = touch;
            }
            if (!touch) break;
          }
        }
        if (!best) return;
        const { id } = group[0];
        chosen.set(id, { th: (way * 2 * Math.PI) / ANGLES, keep: kept });
        written.set(id, best);
        if (met) touching.add(id);
        for (const g of best) taken.add(g.x, g.y);
      };
      for (const { f, group } of jobs) choose(f, group);
      // The first ones chose before the others were there: whatever still touches chooses again.
      for (let round = 0; round < 3; round++) {
        const again = touching;
        touching = new Set();
        for (const { f, group } of jobs) {
          const { id } = group[0];
          const old = written.get(id);
          const meets = old?.some((g) => taken.near(g.x, g.y).filter((d) => d < 625).length > old.filter((o) => (o.x - g.x) ** 2 + (o.y - g.y) ** 2 < 625).length);
          if (old && !meets && !again.has(id)) continue;
          for (const g of old ?? []) taken.remove(g.x, g.y);
          written.delete(id);
          chosen.delete(id);
          choose(f, group);
        }
        if (!touching.size) break;
      }
    }

    function build() {
      const taken = new Cells(24);
      glyphs = [];
      groups.forEach((gs, f) =>
        gs.forEach((group) => {
          const way = chosen.get(group[0].id);
          const on = way && stretch(line(spots[f], way.th).points, spots[f]);
          const set = on && setAlong(on.points, on.from, letters(group.slice(0, way!.keep), size, measure), STEP);
          for (const g of set || []) {
            glyphs.push({ ...g, field: f });
            taken.add(g.x, g.y);
          }
        }),
      );
      const h = head.current!;
      const hw = h.offsetLeft + h.offsetWidth + 8, hh = h.offsetHeight + 8;
      dots = [];
      spots.forEach((s) => {
        for (let i = 0; i < 34; i++) {
          const l = line(s, ((i + 0.5) * 2 * Math.PI) / 34);
          if (s.q < 0 && l.hit) continue; // drawn from its other end
          for (let j = 0; j < l.points.length; j += 2) {
            const [x, y] = l.points[j];
            if (x < 0 || y < 0 || x > W || y > H || (x < hw && y < hh) || !free(x, y) || taken.near(x, y).some((d) => d < 330)) continue;
            let near = 0, far = Infinity;
            spots.forEach((o, k) => {
              const d = Math.hypot(o.x - x, o.y - y);
              if (d < far) {
                far = d;
                near = k;
              }
            });
            dots.push([x, y, near, Math.max(0.14, 0.75 - far / 620), far]);
          }
        }
      });
    }

    function draw() {
      raf = 0;
      if (!c) return;
      const time = still ? 1e6 : performance.now() - shown;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, W, H);
      for (let f = 0; f < spots.length; f++) {
        c.fillStyle = colours[f];
        for (const [x, y, g, alpha, far] of dots) {
          if (g !== f || far > time * 0.35) continue;
          c.globalAlpha = alpha;
          c.beginPath();
          c.arc(x, y, 1.15, 0, 7);
          c.fill();
        }
      }
      c.textAlign = "center";
      c.textBaseline = "middle";
      for (const g of glyphs) {
        const age = (time - 450 - g.n * 1.6) / 350;
        if (age <= 0) continue;
        const id = g.item.id;
        const mine = id === hover;
        const about = !hover || mine || fields[g.field].id === hover || parent.get(id) === hover || parent.get(hover) === id;
        c.globalAlpha = Math.min(1, age) * (about ? 1 : 0.32) * (g.item.old ? 0.6 : 1);
        c.fillStyle = mine ? ink : colours[g.field];
        const a = Math.cos(g.angle) * dpr, b = Math.sin(g.angle) * dpr;
        c.setTransform(a, b, -b, a, g.x * dpr, g.y * dpr);
        if (!g.ch) {
          const R = g.size * 0.2;
          c.beginPath();
          c.arc(0, 0, g.item.kind === "lepton" ? R * 0.8 : R, 0, 7);
          c.fill();
          if (g.item.kind !== "quark") {
            c.strokeStyle = c.fillStyle;
            c.lineWidth = 1.3;
            c.beginPath();
            c.arc(0, 0, R * 1.9, 0, 7);
            c.stroke();
          }
        } else if (g.ch !== " ") {
          c.font = `${g.item.kind === "quark" ? "" : "600 "}${g.size.toFixed(1)}px ${serif}`;
          c.fillText(g.ch, 0, 0);
        }
      }
      c.globalAlpha = 1;
      names.forEach((n, f) => {
        const own = !hover || fields[f].id === hover || parent.get(hover) === fields[f].id || parent.get(parent.get(hover) ?? "") === fields[f].id;
        n.style.opacity = own ? "1" : "0.5";
      });
      if (time < 3000) redraw();
    }
    const redraw = () => {
      raf ||= requestAnimationFrame(draw);
    };

    function resize() {
      const { cols, rows } = grid(fields.length, el.clientWidth);
      H = Math.max(window.innerHeight - 64, 520, rows * ROW[cols]);
      el.style.height = `${H}px`;
      W = el.clientWidth;
      if (!W) return;
      dpr = Math.min(2, devicePixelRatio || 1);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      size = Math.max(13, Math.min(18.5, W / 62));
      for (const n of names) n.style.fontSize = `${Math.max(23, Math.min(cols === 3 ? 28 : 34, W / 34))}px`;
      place();
      plan();
      build();
      draw();
    }

    shown = performance.now();
    resize();
    // The title font may arrive after the first picture.
    let gone = false;
    void document.fonts.load(`600 20px ${serif}`).then(() => document.fonts.ready).then(() => {
      if (gone) return;
      widths.clear();
      resize();
    });
    // The words keep clear of the heading, so it counts too. Once things settle: hiding the sidebar changes the width many times.
    const title = head.current!;
    let room = title.offsetWidth * title.offsetHeight;
    let settle: ReturnType<typeof setTimeout> | undefined;
    const watch = new ResizeObserver(() => {
      clearTimeout(settle);
      settle = setTimeout(() => {
        const now = title.offsetWidth * title.offsetHeight;
        if (el.clientWidth !== W || now !== room) resize();
        room = now;
      }, 90);
    });
    watch.observe(el);
    watch.observe(title);
    window.addEventListener("resize", resize);

    const at = (e: MouseEvent) => {
      const r = cv.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      let near = 15 ** 2, id = "";
      for (const g of glyphs) {
        const d = (g.x - x) ** 2 + (g.y - y) ** 2;
        if (d < near) {
          near = d;
          id = g.item.id;
        }
      }
      return id;
    };
    const point = (id: string) => {
      if (id === hover) return;
      hover = id;
      redraw();
    };
    const move = (e: PointerEvent) => {
      const id = at(e);
      cv.style.cursor = id ? "pointer" : "";
      point(id);
    };
    const open = (e: MouseEvent) => {
      const id = at(e);
      if (!id) return;
      if (e.metaKey || e.ctrlKey) window.open(`/node/${id}`, "_blank");
      else router.push(`/node/${id}`);
    };
    const known = (id: string) => (parent.has(id) || fields.some((f) => f.id === id) ? id : "");
    // Pointing at a page in the sidebar, or at a field's name, picks it out here.
    const over = (e: PointerEvent) => {
      if (e.target === cv) return;
      const row = (e.target as Element).closest?.<HTMLElement>("[data-node-id], [data-field]");
      point(known(row?.dataset.nodeId ?? row?.dataset.field ?? ""));
    };
    cv.addEventListener("pointermove", move);
    cv.addEventListener("click", open);
    document.addEventListener("pointerover", over);

    const undo = names.map((n, i) => {
      let from: [number, number] | null = null;
      let moved = false;
      const down = (e: PointerEvent) => {
        if (e.button || e.pointerType === "touch" || W < 620) return;
        from = [e.clientX - spots[i].x, e.clientY - spots[i].y];
        moved = false;
      };
      const drag = (e: PointerEvent) => {
        if (!from) return;
        const x = e.clientX - from[0], y = e.clientY - from[1];
        if (!moved && Math.hypot(x - spots[i].x, y - spots[i].y) < 5) return;
        moved = true;
        n.style.cursor = "grabbing";
        places[fields[i].id] = [Math.max(0.06, Math.min(0.94, x / W)), Math.max(0.06, Math.min(0.96, y / H))];
        place();
        build();
        redraw();
      };
      const up = () => {
        if (!from) return;
        from = null;
        n.style.cursor = "";
        if (!moved) return;
        localStorage.setItem(PLACES, JSON.stringify(places));
        plan();
        build();
        redraw();
      };
      const click = (e: MouseEvent) => {
        if (moved) e.preventDefault();
        moved = false;
      };
      n.addEventListener("pointerdown", down);
      window.addEventListener("pointermove", drag);
      window.addEventListener("pointerup", up);
      n.addEventListener("click", click, { capture: true });
      return () => {
        n.removeEventListener("pointerdown", down);
        window.removeEventListener("pointermove", drag);
        window.removeEventListener("pointerup", up);
        n.removeEventListener("click", click, { capture: true });
      };
    });

    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      watch.disconnect();
      clearTimeout(settle);
      window.removeEventListener("resize", resize);
      cv.removeEventListener("pointermove", move);
      cv.removeEventListener("click", open);
      document.removeEventListener("pointerover", over);
      undo.forEach((u) => u());
    };
  }, [fields, theme, router]);

  return (
    // As tall from the first paint as it will be once drawn, so nothing jumps.
    <div ref={box} className="gauge-universe" style={{ "--tall": `${grid(fields.length, 1150).rows * ROW[grid(fields.length, 1150).cols]}px`, "--pairs": `${grid(fields.length, 900).rows * ROW[2]}px`, "--all": fields.length } as CSSProperties}>
      <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 h-full w-full" />
      <div ref={head} className="pointer-events-none absolute left-5 top-2 max-w-[80%] md:left-6 [&_a]:pointer-events-auto">
        {children}
      </div>
      {fields.map((f, i) => {
        const [x, y] = home(i, fields.length, 1150, Math.max(830, grid(fields.length, 1150).rows * ROW[grid(fields.length, 1150).cols]));
        return (
          <Link
            key={f.id}
            href={`/node/${f.id}`}
            data-field={f.id}
            draggable={false}
            className="absolute max-w-[92%] -translate-x-1/2 -translate-y-1/2 select-none truncate py-1 text-center font-serif text-[28px] leading-tight transition-opacity"
            style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
          >
            {f.title}
            {f.hidden && <span className="block font-sans text-sm text-[var(--muted)]">Hidden from map</span>}
            {f.description && <span className="sr-only">: {f.description}</span>}
          </Link>
        );
      })}
    </div>
  );
}
