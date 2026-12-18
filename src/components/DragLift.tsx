"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import type { ParticleKind } from "@/lib/particles";
import { still } from "./motion";
import { ParticleGlyph } from "./ParticleGlyph";

export type Lifted = { id: string; title: string; kind: ParticleKind; colour: string; row: DOMRect; x: number; y: number };

/** Stands in for the browser's own picture of what is dragged. */
let blank: HTMLImageElement | null = null;
export function hideDragImage(data: DataTransfer) {
  if (blank) data.setDragImage(blank, 0, 0);
}

/** The row being dragged, lifted off the list as a card: it follows the pointer, and settles where it was let go (or back home). */
export function DragLift({ item }: { item: Lifted }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    const calm = still();
    const to = { x: item.row.left, y: item.row.top };
    const at = { ...to };
    let raf = 0;
    const draw = () => (el.style.transform = `translate(${at.x}px, ${at.y}px)`);
    const step = () => {
      at.x += (to.x - at.x) * 0.32;
      at.y += (to.y - at.y) * 0.32;
      draw();
      raf = Math.abs(to.x - at.x) + Math.abs(to.y - at.y) > 0.3 ? requestAnimationFrame(step) : 0;
    };
    const follow = (e: DragEvent) => {
      to.x = e.clientX - (item.x - item.row.left);
      to.y = e.clientY - (item.y - item.row.top);
      if (calm) {
        Object.assign(at, to);
        draw();
      } else if (!raf) raf = requestAnimationFrame(step);
    };
    draw();
    document.addEventListener("dragover", follow, true);
    return () => {
      document.removeEventListener("dragover", follow, true);
      cancelAnimationFrame(raf);
      if (calm) return;
      const ghost = el.cloneNode(true) as HTMLElement;
      queueMicrotask(() => {
        if (el.isConnected) return;
        document.body.append(ghost);
        const home = document.querySelector(".gauge-side [data-resting]") ?? document.querySelector(`.gauge-side [data-node-id="${CSS.escape(item.id)}"]`);
        const r = home?.getBoundingClientRect();
        const end = r ? `translate(${r.left}px, ${r.top}px)` : ghost.style.transform;
        const gone = ghost.animate([{ transform: ghost.style.transform, opacity: 1 }, { transform: end, opacity: 1, offset: 0.75 }, { transform: end, opacity: 0 }], { duration: 260, easing: "cubic-bezier(.2,.8,.3,1)", fill: "forwards" });
        gone.onfinish = gone.oncancel = () => ghost.remove();
      });
    };
  }, [item]);
  return createPortal(
    <div ref={ref} aria-hidden="true" className="gauge-lift" style={{ width: item.row.width, "--row": item.colour } as CSSProperties}>
      <div>
        <ParticleGlyph kind={item.kind} size={15} colour={item.colour} />
        <span className="min-w-0 truncate">{item.title}</span>
      </div>
    </div>,
    document.body,
  );
}

/** Loaded before the first drag: a picture that isn't ready yet can't stand in. */
export function useBlankDragImage() {
  useEffect(() => {
    if (blank) return;
    blank = new Image();
    blank.src = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
  }, []);
}
