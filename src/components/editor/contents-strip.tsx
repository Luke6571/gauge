"use client";

import { useEffect, useMemo, useReducer, useState } from "react";
import { headingsOf } from "@/lib/headings";
import { openTabOf, TAB_CHANGED } from "./tabs";

const WIDTH = { 1: 16, 2: 12, 3: 8 } as const;

function jumpTo(id: string) {
  const el = document.querySelector<HTMLElement>(`.bn-editor [data-id="${CSS.escape(id)}"]`);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "start" });
  // An animation, not a class: the editor redraws its blocks' attributes and would wipe a class at once.
  el.animate(
    [{ background: "color-mix(in srgb, #E8833A 28%, transparent)", offset: 0 }, { background: "color-mix(in srgb, #E8833A 28%, transparent)", offset: 0.3 }, { background: "transparent" }],
    { duration: 1400, easing: "ease-out" },
  );
}

/** Short lines at the right edge, one per heading, like Notion: hover for the names, click to jump. */
export function ContentsStrip({ doc }: { doc: unknown[] }) {
  const [tick, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    window.addEventListener(TAB_CHANGED, bump);
    return () => window.removeEventListener(TAB_CHANGED, bump);
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `tick` re-reads which tabs are open
  const headings = useMemo(() => headingsOf(doc, (id) => openTabOf(id, 99)), [doc, tick]);

  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      let at: string | null = null;
      for (const h of headings) {
        const el = document.querySelector(`.bn-editor [data-id="${CSS.escape(h.id)}"]`);
        if (el && el.getBoundingClientRect().top < window.innerHeight / 3) at = h.id;
      }
      setCurrent(at ?? headings[0]?.id ?? null);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => {
      window.removeEventListener("scroll", onScroll, { capture: true });
      if (frame) cancelAnimationFrame(frame);
    };
  }, [headings]);

  if (headings.length < 2) return null;
  return (
    <nav aria-label="Contents" className="group fixed right-3 top-1/2 z-30 hidden -translate-y-1/2 min-[1100px]:block">
      <div className="flex flex-col items-end gap-2 py-2 pl-6 group-hover:invisible">
        {headings.map((h) => (
          <span
            key={h.id}
            data-testid="contents-line"
            className="block h-[2px] rounded-full"
            style={{ width: WIDTH[h.level], background: h.id === current ? "var(--ink)" : "var(--muted)", opacity: h.id === current ? 1 : 0.55 }}
          />
        ))}
      </div>
      <ul className="gauge-pop invisible absolute right-0 top-1/2 max-h-[70vh] w-60 origin-right -translate-y-1/2 scale-90 overflow-y-auto py-1.5 text-sm opacity-0 transition-all duration-200 group-hover:visible group-hover:scale-100 group-hover:opacity-100 motion-reduce:transition-none">
        {headings.map((h) => (
          <li key={h.id}>
            <button
              type="button"
              onClick={() => jumpTo(h.id)}
              className={`block w-full truncate px-3 py-1 text-left hover:bg-[var(--chip)] ${h.id === current ? "text-[var(--ink)]" : "text-[var(--muted)]"}`}
              style={{ paddingLeft: 12 + (h.level - 1) * 12 }}
            >
              {h.text}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
