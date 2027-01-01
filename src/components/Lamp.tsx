"use client";

import { useEffect } from "react";

/** Tells the card under the mouse where on it the mouse is (--mx, --my), so it can light up there. */
export function Lamp() {
  useEffect(() => {
    const on = (e: PointerEvent) => {
      const card = e.pointerType === "mouse" && e.target instanceof Element ? e.target.closest<HTMLElement>(".gauge-lamp") : null;
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - r.left}px`);
      card.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    window.addEventListener("pointermove", on, { passive: true });
    return () => window.removeEventListener("pointermove", on);
  }, []);
  return null;
}
