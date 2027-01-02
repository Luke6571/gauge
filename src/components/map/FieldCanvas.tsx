"use client";

import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type Ref } from "react";
import { fitCamera, hitLine, hitTest, linesToPoint, ratioOf, toScreen, toWorld, wheelFactor, zoomAt, type Camera } from "@/lib/map/camera";
import { arrowDirection, isArrow } from "@/lib/map/pan";
import type { MapLines } from "@/lib/map/lines";
import { Motion } from "@/lib/map/motion";
import type { Scene } from "@/lib/map/physics";
import { MAP_TOKENS, type Theme } from "@/lib/theme";
import { drawScene, type Look } from "./draw";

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
  lines: MapLines;
  /** Every page's position: the whole-map view fits these. */
  bounds: { x: number; y: number }[];
  /** 1, or less on a wide map, which zooms in that much further. */
  room: number;
  /** The selected particle: on a busy map, only its lines can be pointed at. */
  selected: string | null;
  theme: Theme;
  /** Hold everything still. */
  paused: boolean;
  focus: string | null;
  neighbours: Set<string> | null;
  /** The line under the pointer, by key. */
  line: string | null;
  onCamera(ratio: number): void;
  /** What is under the pointer: a page, or else an interaction line. */
  onHover(id: string | null, line: string | null): void;
  onSelect(id: string | null): void;
  onOpen(id: string): void;
  /** World-unit drag of a page; `done` once on release. */
  onDrag(id: string, dx: number, dy: number, done: boolean): void;
  /** Double-click on empty space, at this map point. */
  onCreateAt?(x: number, y: number): void;
  ref?: Ref<FieldCanvasHandle>;
};

const FRAME_MS = 33;
const DRAG_SLOP = 3;
const MAX_ZOOM = 60;
const CONTROLS = 120; // px the zoom ruler covers at the bottom
const NAMES = 34; // px for the names of the topmost fields
const ARROW_STEP = 40; // px for a tap
const ARROW_SPEED = 700; // px/s while held
const ZOOM_STEP = 1.2; // for a tap of S or A
const ZOOM_SPEED = 4; // times a second while held

/** S zooms in, A zooms out. */
const zoomKey = (key: string) => (/^[sa]$/i.test(key) ? key.toLowerCase() : null);

/** The map's keys belong to whatever is being typed in or chosen from, and to an open dialog or menu. */
const keysTaken = (e: KeyboardEvent) =>
  e.defaultPrevented ||
  (e.target instanceof Element &&
    !!e.target.closest('input:not([type="checkbox"]), textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"]')) ||
  !!document.querySelector('[role="dialog"], dialog[open], [role="menu"]');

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
  /** Where to open, asked for before the map knew its size. */
  const openAt = useRef<{ x: number; y: number; ratio: number } | null>(null);
  const fonts = useRef<Look["fonts"]>({ serif: "serif", sans: "sans-serif", mono: "monospace" });
  const kickRef = useRef<() => void>(() => {});
  const motion = useRef(new Motion());
  /** The scene where it is now, which is what is seen and pointed at. */
  const sceneNow = () => motion.current.scene(latest.current.scene, latest.current.lines.waves);

  // Drawing loop: animates at ~30 fps while the tab is visible and motion is allowed; otherwise draws on change only.
  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext("2d")!;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let dirty = true;
    let last = 0;
    let wait = FRAME_MS;
    const animating = () => !reduce.matches && !latest.current.paused && document.visibilityState === "visible";
    const draw = () => {
      const p = latest.current;
      const c = cam.current;
      if (!c || !size.current.w) return;
      drawScene(ctx, sceneNow(), p.lines, c, size.current, { theme: p.theme, tokens: MAP_TOKENS[p.theme], fonts: fonts.current }, {
        focus: p.focus,
        neighbours: p.neighbours,
        line: p.line,
        time: motion.current.time,
      }, motion.current);
    };
    const loop = (now: number) => {
      raf = 0;
      const anim = animating();
      el.dataset.animating = String(anim);
      if (dirty || (anim && now - last >= wait)) {
        if (!anim) motion.current.fade = 1;
        else if (cam.current) motion.current.step(Math.min(0.1, (now - last) / 1000), cam.current.k);
        const t0 = performance.now();
        draw();
        // On a slow machine, fewer frames: drawing never takes more than about half the time.
        wait = Math.max(FRAME_MS, (performance.now() - t0) * 2);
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
      fit.current = fitCamera(latest.current.bounds, width, height, CONTROLS, NAMES);
      if (!cam.current) {
        const o = openAt.current;
        cam.current = o ? { cx: o.x, cy: o.y, k: fit.current.k / o.ratio } : fit.current;
      }
      latest.current.onCamera(ratioOf(cam.current, fit.current));
      kick();
    });
    ro.observe(box.current!);

    const readFonts = () => {
      const css = getComputedStyle(document.documentElement);
      const read = (v: string, fallback: string) => css.getPropertyValue(v).trim() || fallback;
      fonts.current = { serif: read("--face-head", "serif"), sans: read("--face-ui", "sans-serif"), mono: read("--face-mono", "monospace") };
      kick();
    };
    void document.fonts.ready.then(readFonts);
    // The canvas itself can be what first asks for a font: draw again once it has arrived.
    document.fonts.addEventListener("loadingdone", readFonts);

    return () => {
      document.fonts.removeEventListener("loadingdone", readFonts);
      cancelAnimationFrame(raf);
      ro.disconnect();
      reduce.removeEventListener("change", kick);
      document.removeEventListener("visibilitychange", kick);
    };
  }, []);

  // Redraw whenever what is shown changes.
  useEffect(() => {
    kickRef.current();
  }, [props.scene, props.lines, props.theme, props.focus, props.neighbours, props.line, props.paused]);
  useEffect(() => {
    const { w, h } = size.current;
    if (w) fit.current = fitCamera(props.bounds, w, h, CONTROLS, NAMES);
  }, [props.bounds]);

  const setCam = (c: Camera) => {
    cam.current = c;
    latest.current.onCamera(ratioOf(c, fit.current));
    kickRef.current();
  };

  const glides = useRef(0);
  const glide = (target: Camera) => {
    const mine = ++glides.current;
    const from = cam.current ?? target;
    const t0 = performance.now();
    const step = (now: number) => {
      if (mine !== glides.current) return;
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
    animateTo: (x, y, ratio) => {
      if (cam.current) glide({ cx: x, cy: y, k: fit.current.k / ratio });
      else openAt.current = { x, y, ratio };
    },
    zoomTo: (ratio) => {
      const c = cam.current ?? fit.current;
      glide({ cx: c.cx, cy: c.cy, k: fit.current.k / Math.min(2, Math.max(props.room / MAX_ZOOM, ratio)) });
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
      const scene = sceneNow();
      const n = [...scene.nodes, ...scene.regions].find((x) => x.id === id);
      if (!c || !n) return null;
      const [x, y] = toScreen(c, n.x, n.y, size.current.w, size.current.h);
      return { x, y };
    },
  }));

  const gesture = useRef<{ mode: "drag" | "pan"; id: string | null; x: number; y: number; moved: number } | null>(null);
  const hovered = useRef<{ id: string | null; line: string | null }>({ id: null, line: null });
  const pointer = useRef<readonly [number, number] | null>(null);
  /** A ring spreads through the fields from a particle. */
  const ripple = (id: string, strength: number) => {
    const n = latest.current.scene.nodes.find((x) => x.id === id);
    if (n && canvas.current?.dataset.animating === "true") motion.current.ripple(n.x, n.y, strength);
  };
  const setHover = (id: string | null, line: string | null) => {
    if (id === hovered.current.id && line === hovered.current.line) return;
    if (id && id !== hovered.current.id) ripple(id, 0.6);
    hovered.current = { id, line };
    latest.current.onHover(id, line);
  };
  /** Works out what is under the pointer, which may be still while the map moves. */
  const updateHover = () => {
    const c = cam.current;
    if (!c || !pointer.current || gesture.current) return;
    const [sx, sy] = pointer.current;
    const { w, h } = size.current;
    const scene = sceneNow();
    const id = hitTest(scene, c, sx, sy, w, h);
    // Once a hadron's quarks show, the lines inside it come before the hadron itself.
    const openHadron = scene.depth >= 2 && scene.nodes.find((n) => n.id === id)?.particle === "hadron";
    const line = !id || openHadron ? (hitLine(linesToPoint(scene, latest.current.selected), c, sx, sy, w, h)?.key ?? null) : null;
    canvas.current!.style.cursor = id && !line ? "pointer" : "";
    setHover(line ? null : id, line);
  };

  // Wheel zoom needs a non-passive listener to stop the page scrolling.
  useEffect(() => {
    const el = canvas.current!;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const c = cam.current;
      if (!c) return;
      const r = el.getBoundingClientRect();
      const { w, h } = size.current;
      setCam(zoomAt(c, e.clientX - r.left, e.clientY - r.top, wheelFactor(e.deltaY), w, h, fit.current.k / 2, (fit.current.k * MAX_ZOOM) / latest.current.room));
      updateHover();
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
    // updateHover and setCam only read refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Arrow keys move the view, S and A zoom it: a step for a tap, smoothly while held.
  useEffect(() => {
    const held = new Set<string>();
    let raf = 0;
    let last = 0;
    const pan = (px: number) => {
      const c = cam.current;
      if (!c) return;
      const [x, y] = arrowDirection(held);
      setCam({ ...c, cx: c.cx + (x * px) / c.k, cy: c.cy + (y * px) / c.k });
      updateHover();
    };
    const zoom = (by: number) => {
      const c = cam.current;
      const way = Number(held.has("s")) - Number(held.has("a"));
      if (!c || !way) return;
      const { w, h } = size.current;
      setCam(zoomAt(c, w / 2, h / 2, by ** way, w, h, fit.current.k / 2, (fit.current.k * MAX_ZOOM) / latest.current.room));
      updateHover();
    };
    const step = (now: number) => {
      raf = 0;
      if (!held.size) return;
      const s = Math.min(50, Math.max(0, now - last)) / 1000;
      pan(ARROW_SPEED * s);
      zoom(ZOOM_SPEED ** s);
      last = now;
      raf = requestAnimationFrame(step);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      // With ⌘ held the browser never reports an arrow's release.
      if (e.metaKey || e.ctrlKey || e.altKey) return held.clear();
      const z = zoomKey(e.key);
      if ((!z && !isArrow(e.key)) || keysTaken(e)) return;
      e.preventDefault();
      const key = z ?? e.key;
      if (held.has(key)) return;
      glides.current++; // the user takes over from any glide
      held.add(key);
      if (z) zoom(ZOOM_STEP);
      else pan(ARROW_STEP);
      last = performance.now();
      if (!raf) raf = requestAnimationFrame(step);
    };
    const onKeyUp = (e: KeyboardEvent) => held.delete(zoomKey(e.key) ?? e.key);
    const stop = () => held.clear();
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", stop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", stop);
    };
    // updateHover and setCam only read refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const local = (e: React.PointerEvent | React.MouseEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  const hit = (sx: number, sy: number) => (cam.current ? hitTest(sceneNow(), cam.current, sx, sy, size.current.w, size.current.h) : null);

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
          if (hovered.current.line) setHover(null, null);
          gesture.current = { mode: id ? "drag" : "pan", id, x: sx, y: sy, moved: 0 };
          e.currentTarget.style.cursor = id ? "grabbing" : "move";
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
            if (g.moved <= DRAG_SLOP) return;
            if (g.mode === "pan") setCam({ ...c, cx: c.cx - dx / c.k, cy: c.cy - dy / c.k });
            else props.onDrag(g.id!, dx / c.k, dy / c.k, false);
            return;
          }
          pointer.current = [sx, sy];
          updateHover();
        }}
        onPointerUp={(e) => {
          const g = gesture.current;
          gesture.current = null;
          e.currentTarget.style.cursor = "";
          if (!g) return;
          if (g.moved > DRAG_SLOP) {
            if (g.mode === "drag") props.onDrag(g.id!, 0, 0, true);
            return;
          }
          const [sx, sy] = local(e);
          const id = hit(sx, sy);
          if (id) ripple(id, 1);
          props.onSelect(id);
        }}
        onPointerCancel={(e) => {
          // A touch the browser takes over (scroll, palm, system gesture): keep a moved particle where it is.
          const g = gesture.current;
          gesture.current = null;
          e.currentTarget.style.cursor = "";
          if (g?.mode === "drag" && g.moved > DRAG_SLOP) props.onDrag(g.id!, 0, 0, true);
          kickRef.current();
        }}
        onPointerLeave={() => {
          if (gesture.current) return;
          pointer.current = null;
          setHover(null, null);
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
