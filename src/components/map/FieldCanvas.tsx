"use client";

import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type Ref } from "react";
import { fitCamera, hitTest, ratioOf, toScreen, toWorld, wheelFactor, zoomAt, type Camera } from "@/lib/map/camera";
import type { Scene } from "@/lib/map/physics";
import { MAP_TOKENS, type Theme } from "@/lib/theme";
import { drawScene, type Look, type Pending } from "./draw";

export type FieldCanvasHandle = {
  /** Glide to a world point at a zoom ratio (1 = whole map). */
  animateTo(x: number, y: number, ratio: number): void;
  /** Glide to a zoom ratio, keeping the centre where it is. */
  zoomTo(ratio: number): void;
  /** The world point at the middle of the view now. */
  centre(): { x: number; y: number };
  reset(): void;
  /** The map point under a canvas pixel. */
  worldAt(sx: number, sy: number): { x: number; y: number } | null;
  /** Where a visible particle is on the canvas now (CSS pixels), or null. */
  screenOf(id: string): { x: number; y: number } | null;
};

type Props = {
  scene: Scene;
  /** Every page's position: the whole-map view fits these. */
  bounds: { x: number; y: number }[];
  theme: Theme;
  focus: string | null;
  neighbours: Set<string> | null;
  onCamera(ratio: number): void;
  onHover(id: string | null): void;
  onSelect(id: string | null): void;
  onOpen(id: string): void;
  /** World-unit drag of a page; `done` once on release. */
  onDrag(id: string, dx: number, dy: number, done: boolean): void;
  /** When on, a drag from a particle draws an interaction instead of moving it (Shift does the same). */
  interactMode?: boolean;
  /** A drag from one visible particle released on another. */
  onInteract?(sourceId: string, targetId: string): void;
  /** Double-click on empty space, at this map point. */
  onCreateAt?(x: number, y: number): void;
  ref?: Ref<FieldCanvasHandle>;
};

const FRAME_MS = 33;
const DRAG_SLOP = 3;
const MAX_ZOOM = 60;

/** The field map, drawn on a canvas: pan, zoom at the cursor, hover, click, double-click to open, drag to move. */
export function FieldCanvas({ ref, ...props }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef(props);
  useLayoutEffect(() => {
    latest.current = props;
  });
  const cam = useRef<Camera | null>(null);
  const fit = useRef<Camera>({ cx: 0, cy: 0, k: 1 });
  const size = useRef({ w: 0, h: 0, dpr: 1 });
  const fonts = useRef<Look["fonts"]>({ serif: "serif", sans: "sans-serif", mono: "monospace" });
  const kickRef = useRef<() => void>(() => {});
  const pending = useRef<Pending | null>(null);

  // Drawing loop: animates at ~30 fps while the tab is visible and motion is allowed; otherwise draws on change only.
  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext("2d")!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let dirty = true;
    let last = 0;
    const start = performance.now();
    const animating = () => !reduce.matches && document.visibilityState === "visible";
    const draw = (now: number) => {
      const p = latest.current;
      const c = cam.current;
      if (!c || !size.current.w) return;
      drawScene(ctx, p.scene, c, size.current, { theme: p.theme, tokens: MAP_TOKENS[p.theme], fonts: fonts.current }, {
        focus: p.focus,
        neighbours: p.neighbours,
        pending: pending.current,
        time: animating() ? (now - start) / 1000 : 0,
      });
    };
    const loop = (now: number) => {
      raf = 0;
      const anim = animating();
      el.dataset.animating = String(anim);
      if (dirty || (anim && now - last >= FRAME_MS)) {
        draw(now);
        dirty = false;
        last = now;
      }
      if (anim) raf = requestAnimationFrame(loop);
    };
    const kick = () => {
      dirty = true;
      if (!raf) raf = requestAnimationFrame(loop);
    };
    kickRef.current = kick;
    reduce.addEventListener("change", kick);
    document.addEventListener("visibilitychange", kick);

    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const dpr = window.devicePixelRatio || 1;
      size.current = { w: width, h: height, dpr };
      el.width = Math.round(width * dpr);
      el.height = Math.round(height * dpr);
      fit.current = fitCamera(latest.current.bounds, width, height);
      if (!cam.current) cam.current = fit.current;
      latest.current.onCamera(ratioOf(cam.current, fit.current));
      kick();
    });
    ro.observe(box.current!);

    void document.fonts.ready.then(() => {
      const css = getComputedStyle(document.documentElement);
      const read = (v: string, fallback: string) => css.getPropertyValue(v).trim() || fallback;
      fonts.current = { serif: read("--font-stix", "serif"), sans: read("--font-plex", "sans-serif"), mono: read("--font-plexmono", "monospace") };
      kick();
    });

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      reduce.removeEventListener("change", kick);
      document.removeEventListener("visibilitychange", kick);
    };
  }, []);

  // Redraw whenever what is shown changes.
  useEffect(() => {
    kickRef.current();
  }, [props.scene, props.theme, props.focus, props.neighbours]);
  useEffect(() => {
    const { w, h } = size.current;
    if (w) fit.current = fitCamera(props.bounds, w, h);
  }, [props.bounds]);

  const setCam = (c: Camera) => {
    cam.current = c;
    latest.current.onCamera(ratioOf(c, fit.current));
    kickRef.current();
  };

  const glide = (target: Camera) => {
    const from = cam.current ?? target;
    const t0 = performance.now();
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / 400);
      const e = u * (2 - u);
      setCam({
        cx: from.cx + (target.cx - from.cx) * e,
        cy: from.cy + (target.cy - from.cy) * e,
        k: Math.exp(Math.log(from.k) + (Math.log(target.k) - Math.log(from.k)) * e),
      });
      if (u < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  useImperativeHandle(ref, () => ({
    animateTo: (x, y, ratio) => glide({ cx: x, cy: y, k: fit.current.k / ratio }),
    zoomTo: (ratio) => {
      const c = cam.current ?? fit.current;
      glide({ cx: c.cx, cy: c.cy, k: fit.current.k / Math.min(2, Math.max(1 / MAX_ZOOM, ratio)) });
    },
    centre: () => {
      const c = cam.current ?? fit.current;
      return { x: c.cx, y: c.cy };
    },
    reset: () => glide(fit.current),
    worldAt: (sx, sy) => {
      const c = cam.current;
      if (!c) return null;
      const [x, y] = toWorld(c, sx, sy, size.current.w, size.current.h);
      return { x, y };
    },
    screenOf: (id) => {
      const c = cam.current;
      const n = [...latest.current.scene.nodes, ...latest.current.scene.regions].find((x) => x.id === id);
      if (!c || !n) return null;
      const [x, y] = toScreen(c, n.x, n.y, size.current.w, size.current.h);
      return { x, y };
    },
  }));

  // Wheel zoom needs a non-passive listener to stop the page scrolling.
  useEffect(() => {
    const el = canvas.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const c = cam.current;
      if (!c) return;
      const r = el.getBoundingClientRect();
      const { w, h } = size.current;
      setCam(zoomAt(c, e.clientX - r.left, e.clientY - r.top, wheelFactor(e.deltaY), w, h, fit.current.k / 2, fit.current.k * MAX_ZOOM));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const gesture = useRef<{ mode: "drag" | "pan" | "interact"; id: string | null; x: number; y: number; moved: number } | null>(null);
  const hovered = useRef<string | null>(null);
  const local = (e: React.PointerEvent | React.MouseEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  const hit = (sx: number, sy: number) => (cam.current ? hitTest(latest.current.scene, cam.current, sx, sy, size.current.w, size.current.h) : null);

  return (
    <div ref={box} className="absolute inset-0">
      <canvas
        ref={canvas}
        data-animating="false"
        aria-label="Map of your particles as a field"
        role="img"
        className="block h-full w-full touch-none"
        onPointerDown={(e) => {
          const [sx, sy] = local(e);
          const id = hit(sx, sy);
          const interact = !!id && (e.shiftKey || !!props.interactMode);
          gesture.current = { mode: interact ? "interact" : id ? "drag" : "pan", id, x: sx, y: sy, moved: 0 };
          if (interact) pending.current = { from: id!, sx, sy, to: null };
          e.currentTarget.style.cursor = interact ? "crosshair" : id ? "grabbing" : "move";
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const [sx, sy] = local(e);
          const g = gesture.current;
          const c = cam.current;
          if (g && c) {
            const dx = sx - g.x;
            const dy = sy - g.y;
            g.moved += Math.hypot(dx, dy);
            g.x = sx;
            g.y = sy;
            if (g.mode === "interact") {
              const over = hit(sx, sy);
              pending.current = { from: g.id!, sx, sy, to: over && over !== g.id ? over : null };
              kickRef.current();
              return;
            }
            if (g.moved <= DRAG_SLOP) return;
            if (g.mode === "pan") setCam({ ...c, cx: c.cx - dx / c.k, cy: c.cy - dy / c.k });
            else props.onDrag(g.id!, dx / c.k, dy / c.k, false);
            return;
          }
          const id = hit(sx, sy);
          e.currentTarget.style.cursor = id ? "pointer" : "";
          if (id !== hovered.current) {
            hovered.current = id;
            props.onHover(id);
          }
        }}
        onPointerUp={(e) => {
          const g = gesture.current;
          gesture.current = null;
          e.currentTarget.style.cursor = "";
          if (!g) return;
          if (g.mode === "interact") {
            const target = pending.current?.to ?? null;
            pending.current = null;
            kickRef.current();
            if (target) props.onInteract?.(g.id!, target);
            else if (g.moved <= DRAG_SLOP) props.onSelect(g.id);
            return;
          }
          if (g.moved > DRAG_SLOP) {
            if (g.mode === "drag") props.onDrag(g.id!, 0, 0, true);
            return;
          }
          const [sx, sy] = local(e);
          props.onSelect(hit(sx, sy));
        }}
        onPointerCancel={(e) => {
          // A touch the browser takes over (scroll, palm, system gesture): drop any half-drawn interaction, keep a moved particle where it is.
          const g = gesture.current;
          gesture.current = null;
          e.currentTarget.style.cursor = "";
          pending.current = null;
          if (g?.mode === "drag" && g.moved > DRAG_SLOP) props.onDrag(g.id!, 0, 0, true);
          kickRef.current();
        }}
        onPointerLeave={() => {
          if (gesture.current) return;
          hovered.current = null;
          props.onHover(null);
        }}
        onDoubleClick={(e) => {
          const [sx, sy] = local(e);
          const id = hit(sx, sy);
          // Once a hadron's quarks show, empty space inside it is room for a new quark (its card still opens it).
          const scene = latest.current.scene;
          const roomInHadron = !!id && scene.depth >= 2 && scene.nodes.find((n) => n.id === id)?.particle === "hadron";
          if (id && !roomInHadron) return props.onOpen(id);
          const c = cam.current;
          if (!c || !props.onCreateAt) return;
          const [x, y] = toWorld(c, sx, sy, size.current.w, size.current.h);
          props.onCreateAt(x, y);
        }}
      />
    </div>
  );
}
