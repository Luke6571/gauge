/** How things come and go: pop-ups grow from whatever opened them and shrink back, and the theme spreads like ink. */

const OUT = "cubic-bezier(.2,.9,.25,1)";
/** Nothing moves for someone who asked for less motion (or in a test without animations). */
export const still = () => typeof Element.prototype.animate !== "function" || !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// What was last used to open something: the pointer (where it is), or the keyboard (whatever has the focus).
let pointer = { x: 0, y: 0 };
let byKey = false;
if (typeof window !== "undefined") {
  const at = (e: PointerEvent) => {
    pointer = { x: e.clientX, y: e.clientY };
    byKey = false;
  };
  window.addEventListener("pointermove", at, { capture: true, passive: true });
  window.addEventListener("pointerdown", at, { capture: true, passive: true });
  window.addEventListener("keydown", () => (byKey = true), { capture: true, passive: true });
}

function origin() {
  if (!byKey) return pointer;
  const el = document.activeElement;
  const sel = window.getSelection();
  // While writing, that's the text cursor.
  const r = el instanceof HTMLElement && el.isContentEditable && sel?.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : el && el !== document.body ? el.getBoundingClientRect() : null;
  return r && (r.width || r.height) ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: window.innerWidth / 2, y: 80 };
}

type Kind = "pop" | "fade" | "slide" | "unroll";
const HIDDEN: Record<Kind, Keyframe> = {
  pop: { opacity: 0, transform: "scale(.82)" },
  fade: { opacity: 0 },
  slide: { opacity: 0.4, transform: "translateX(100%)" },
  unroll: { opacity: 0, transform: "scale(.94)" },
};
const SHOWN: Keyframe = { opacity: 1, transform: "none" };
const IN_MS: Record<Kind, number> = { pop: 240, fade: 200, slide: 380, unroll: 420 };

/**
 * Give this to a pop-up as its `ref`: it grows from what opened it, and when React takes it away a picture of it
 * shrinks back. `data-motion` picks another way: "fade" (a backdrop), "slide" (a side panel), "unroll" (a search box).
 */
export function popIn(el: HTMLElement | null) {
  if (!el || still()) return;
  const kind = (el.dataset.motion as Kind | undefined) ?? "pop";
  const from = origin();
  let pivot = "50% 0";
  // After this commit: a pop-up may still be moving itself to where there is room.
  queueMicrotask(() => {
    if (!el.isConnected) return;
    if (kind === "pop") {
      const r = el.getBoundingClientRect();
      pivot = `${from.x - r.left}px ${from.y - r.top}px`;
    }
    if (kind === "unroll") {
      // A round icon's worth of it first, then the line, then what hangs below.
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const line = Math.min(h, 50);
      const side = Math.max(0, w / 2 - line / 2);
      el.animate(
        [
          { opacity: 0, clipPath: `inset(0px ${side}px ${h - line}px ${side}px round ${line / 2}px)` },
          { opacity: 1, clipPath: `inset(0px ${side}px ${h - line}px ${side}px round ${line / 2}px)`, offset: 0.12 },
          { opacity: 1, clipPath: `inset(0px 0px ${h - line}px 0px round ${line / 2}px)`, offset: 0.62 },
          { opacity: 1, clipPath: "inset(0px 0px 0px 0px round 14px)" },
        ],
        { duration: IN_MS.unroll, easing: "cubic-bezier(.3,.7,.2,1)" },
      );
      return;
    }
    el.style.transformOrigin = pivot;
    el.animate([HIDDEN[kind], SHOWN], { duration: IN_MS[kind], easing: OUT });
  });

  return () => {
    for (const a of el.getAnimations()) a.cancel();
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const ghost = el.cloneNode(kind !== "fade") as HTMLElement;
    queueMicrotask(() => {
      if (el.isConnected) return; // only React checking its effects, or a page put aside
      for (const x of [ghost, ...ghost.querySelectorAll<HTMLElement>("*")]) for (const a of ["id", "role", "aria-label", "aria-labelledby", "autofocus", "data-testid"]) x.removeAttribute(a);
      ghost.setAttribute("aria-hidden", "true");
      ghost.inert = true;
      Object.assign(ghost.style, { position: "fixed", left: `${r.left}px`, top: `${r.top}px`, right: "auto", bottom: "auto", width: `${r.width}px`, height: `${r.height}px`, maxWidth: "none", margin: "0", pointerEvents: "none", transformOrigin: pivot });
      document.body.append(ghost);
      const gone = ghost.animate([SHOWN, HIDDEN[kind]], { duration: kind === "slide" ? 260 : 150, easing: "cubic-bezier(.4,0,.8,.4)", fill: "forwards" });
      gone.onfinish = gone.oncancel = () => ghost.remove();
    });
  };
}

/** Bring a place in a note into view and light it for a moment. Animated, not a class: the editor redraws its blocks and would wipe a class at once. */
export function showPlace(el: HTMLElement, block: ScrollLogicalPosition = "center") {
  el.scrollIntoView({ behavior: still() ? "auto" : "smooth", block });
  const lit = "color-mix(in srgb, var(--accent) 26%, transparent)";
  el.animate?.([{ background: lit }, { background: lit, offset: 0.35 }, { background: "transparent" }], { duration: 1600, easing: "ease-out" });
}

/** A blot of ink around (x, y): a circle of radius r whose edge wavers by `rough`. */
function blot(x: number, y: number, r: number, rough: number, turn: number) {
  const points: string[] = [];
  for (let i = 0; i < 120; i++) {
    const t = (i / 120) * Math.PI * 2;
    const wave = Math.sin(t * 3 + turn) * 0.45 + Math.sin(t * 5 - turn * 1.7) * 0.3 + Math.sin(t * 9 + turn * 2.3) * 0.15 + Math.sin(t * 16 - turn) * 0.1;
    const d = Math.max(0, r * (1 + rough * wave));
    points.push(`${(x + Math.cos(t) * d).toFixed(1)}px ${(y + Math.sin(t) * d).toFixed(1)}px`);
  }
  return `polygon(${points.join(",")})`;
}

/** Make `change` to the page's colours, the new ones spreading out from `el` like ink. */
export function inkFrom(el: Element, change: () => void) {
  if (still() || !document.startViewTransition) return change();
  const b = el.getBoundingClientRect();
  const x = b.left + b.width / 2;
  const y = b.top + b.height / 2;
  const far = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  const root = document.documentElement;
  root.dataset.ink = "";
  const spread = document.startViewTransition(async () => {
    change();
    // Whatever draws with the theme (the map, the editor) hears of it just after.
    await new Promise((r) => setTimeout(r, 30));
  });
  spread.ready
    .then(() => {
      const frames = [0, 0.06, 0.16, 0.32, 0.55, 0.8, 1].map((p, i) => ({ clipPath: blot(x, y, far * 1.12 * p, 0.2 * (1 - p) + 0.03, i * 0.5), offset: i / 6 }));
      root.animate(frames, { duration: 900, easing: "cubic-bezier(.45,.05,.35,1)", fill: "both", pseudoElement: "::view-transition-new(root)" });
    })
    .catch(() => {}); // skipped (a second press, or a hidden tab): the colours have changed all the same
  void spread.finished.catch(() => {}).then(() => delete root.dataset.ink);
}

/** Where each row of a list is, by id. */
export function rowTops(list: Element | null) {
  const tops = new Map<string, number>();
  for (const el of list?.querySelectorAll<HTMLElement>("[data-node-id]") ?? []) tops.set(el.dataset.nodeId!, el.getBoundingClientRect().top);
  return tops;
}

/** After a list changed: rows glide from where they were (`before`) to where they are, and new ones fade in. */
export function glideRows(list: HTMLElement | null, before: Map<string, number>) {
  if (!list || !before.size || still()) return;
  for (const li of list.querySelectorAll("li")) for (const a of li.getAnimations()) if (a.id === "glide") a.cancel();
  // Any gap that was open is closed at once: the rows' glide covers it.
  list.dataset.still = "";
  const now = rowTops(list);
  requestAnimationFrame(() => delete list.dataset.still);
  const moved = (id: string | undefined) => (id !== undefined && before.has(id) && now.has(id) ? before.get(id)! - now.get(id)! : 0);
  for (const [id] of now) {
    const li = list.querySelector(`[data-node-id="${CSS.escape(id)}"]`)?.parentElement;
    if (!li) continue;
    const holder = li.parentElement?.closest("li")?.querySelector<HTMLElement>(":scope > [data-node-id]")?.dataset.nodeId;
    if (!before.has(id)) {
      if (!holder || before.has(holder)) li.animate([{ opacity: 0 }, { opacity: 1 }], { id: "glide", duration: 320 });
      continue;
    }
    // Its holder's glide already carries it.
    const by = moved(id) - moved(holder);
    if (Math.abs(by) > 1) li.animate([{ transform: `translateY(${by}px)` }, { transform: "none" }], { id: "glide", duration: 340, easing: "cubic-bezier(.2,.8,.25,1)" });
  }
}

/** A deleted row folds away and the list closes over it; `then` once it has. */
export function foldAway(li: HTMLElement | null | undefined, then: () => void) {
  if (!li || still() || !li.offsetHeight) return then();
  const h = li.offsetHeight;
  Object.assign(li.style, { overflow: "hidden", transformOrigin: "50% 0", pointerEvents: "none" });
  const fold = li.animate(
    [
      { height: `${h}px`, opacity: 1, transform: "perspective(700px) rotateX(0deg)" },
      { height: `${h * 0.55}px`, opacity: 0.55, transform: "perspective(700px) rotateX(-50deg)", offset: 0.5 },
      { height: "0px", opacity: 0, transform: "perspective(700px) rotateX(-88deg)" },
    ],
    { duration: 380, delay: 90, easing: "cubic-bezier(.4,.1,.2,1)", fill: "both" },
  );
  fold.onfinish = fold.oncancel = then;
}
