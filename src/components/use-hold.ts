"use client";

import { useEffect, useState, type RefObject } from "react";

/** What Tab stops at. In a set of radio buttons that is only the chosen one. */
const stops = (box: HTMLElement) =>
  [...box.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href]")].filter(
    (el) => !(el instanceof HTMLInputElement && el.type === "radio" && !el.checked),
  );

/** Keeps Tab inside an open box, and when it closes gives the focus back to what opened it (returned here). */
export function useHold(box: RefObject<HTMLElement | null>) {
  const [back] = useState(() => (typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null)));
  useEffect(() => {
    if (!box.current) return; // shown in place, not as a pop-up
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !box.current) return;
      const all = stops(box.current);
      const first = all[0], last = all[all.length - 1];
      const at = document.activeElement;
      if (at !== (e.shiftKey ? first : last) && box.current.contains(at)) return;
      e.preventDefault();
      (e.shiftKey ? last : first)?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      // Once the click or key that closed it is over, and only if nothing else has taken the focus.
      setTimeout(() => {
        if (!box.current && document.activeElement === document.body) back?.focus({ preventScroll: true });
      });
    };
  }, [box, back]);
  return back;
}
