"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { popIn } from "./motion";

/** A small menu under (or, with no room, above) whatever opened it; Escape or a click elsewhere closes it. */
export function PopMenu({ anchor, label, width = 176, onClose, children }: { anchor: DOMRect; label?: string; width?: number; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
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
    <div ref={ref} role="menu" aria-label={label} className="gauge-pop fixed z-50 p-1" style={{ top, width, left: Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8)) }}>
      {children}
    </div>,
    document.body,
  );
}

export function PopItem({ label, danger = false, onPick, onHint }: { label: string; danger?: boolean; onPick: () => void; onHint?: (on: boolean) => void }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onPick}
      onMouseEnter={() => onHint?.(true)}
      onMouseLeave={() => onHint?.(false)}
      onFocus={() => onHint?.(true)}
      onBlur={() => onHint?.(false)}
      className={`block w-full rounded px-3 py-1 text-left text-sm hover:bg-[var(--chip)] focus:bg-[var(--chip)] focus:outline-none ${danger ? "text-[var(--bad)]" : "text-[var(--ink)]"}`}
    >
      {label}
    </button>
  );
}
