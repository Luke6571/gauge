"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { popIn } from "./motion";
import { useHold } from "./use-hold";

/** A small menu under (or, with no room, above) whatever opened it; Escape or a click elsewhere closes it. */
export function PopMenu({ anchor, label, width = 224, onClose, children }: { anchor: DOMRect; label?: string; width?: number; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const back = useHold(ref);
  const [top, setTop] = useState(anchor.bottom + 2);
  useLayoutEffect(() => popIn(ref.current), []);
  useLayoutEffect(() => {
    const h = ref.current?.offsetHeight ?? 0;
    if (anchor.bottom + 2 + h > window.innerHeight - 8) setTop(Math.max(8, window.innerHeight - 8 - h));
  }, [anchor]);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>("[role=menuitem]")?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]") ?? [])];
      const at = items.indexOf(document.activeElement as HTMLButtonElement);
      e.preventDefault();
      items[(at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
    };
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [onClose]);
  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      className="gauge-pop fixed z-50 p-1"
      style={{ top, width, left: Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8)) }}
      // A box opened by a choice then gives the focus back to what opened this menu, not to the menu.
      onClickCapture={() => back?.focus({ preventScroll: true })}
    >
      {children}
    </div>,
    document.body,
  );
}

/** Small line drawings for menus, 18 across. */
const ICONS = {
  add: "M9 4v10M4 9h10",
  rename: "M4 14l.6-3L11.5 4.1a1.3 1.3 0 0 1 1.9 0l.5.5a1.3 1.3 0 0 1 0 1.9L7 13.4 4 14zM10.3 5.3l2.4 2.4",
  symbol: "M13 4H5l4.4 5L5 14h8",
  colour: "M9 3.5s4.5 4.7 4.5 7.5a4.5 4.5 0 0 1-9 0C4.500 8.200 9 3.500 9 3.500z",
  font: "M4 14l4.600-10h.8L14 14M5.800 10.500h6.400",
  hide: "M2.500 9S5 4.800 9 4.800 15.500 9 15.500 9 13 13.200 9 13.200 2.500 9 2.500 9zM9 7.200a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600",
  deconfine: "M8 10L3.500 14.500M3.500 11v3.500H7M10 8l4.500-4.500M11 3.500h3.500V7",
  hadronize: "M9 3a6 6 0 1 0 0 12A6 6 0 0 0 9 3zM6.700 9.800h.01M11.300 8.200h.01",
  confine: "M3.500 14.500L8 10M4.500 10H8v3.500M14.500 3.500L10 8M10 4.500V8h3.500",
  tunnel: "M2.500 9c1-3 2-3 3 0s2 3 3 0M10.500 9h5M13 6.500L15.500 9 13 11.500",
  delete: "M4 5.500h10M7.200 5.500V4h3.600v1.500M5.300 5.500l.6 8.500h6.200l.6-8.500",
} as const;
export type Icon = keyof typeof ICONS;

export function PopItem({ label, icon, danger = false, onPick, onHint }: { label: string; icon?: Icon; danger?: boolean; onPick: () => void; onHint?: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onPick}
      onMouseEnter={() => onHint?.(true)}
      onMouseLeave={() => onHint?.(false)}
      onFocus={() => onHint?.(true)}
      onBlur={() => onHint?.(false)}
      className="gauge-item"
      data-danger={danger || undefined}
    >
      {icon && (
        <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={ICONS[icon]} />
        </svg>
      )}
      {label}
    </button>
  );
}
