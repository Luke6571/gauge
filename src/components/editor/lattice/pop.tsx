"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type SyntheticEvent } from "react";
import { createPortal } from "react-dom";
import { popIn } from "../../motion";

const stop = (e: SyntheticEvent) => e.stopPropagation();

/** A small panel under `anchor`; Escape or a click elsewhere closes it. Unlike PopMenu it holds boxes to type in. */
export function Pop({ anchor, label, width = 240, onClose, children }: { anchor: HTMLElement; label: string; width?: number; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useLayoutEffect(() => popIn(ref.current), []);
  useLayoutEffect(() => {
    const place = () => {
      const el = ref.current;
      if (!el) return;
      const a = anchor.getBoundingClientRect();
      const h = el.offsetHeight;
      const below = a.bottom + 4;
      el.style.top = `${below + h > window.innerHeight - 8 ? Math.max(8, Math.min(a.top - h - 4 >= 8 ? a.top - h - 4 : window.innerHeight - 8 - h)) : below}px`;
      el.style.left = `${Math.max(8, Math.min(a.left, window.innerWidth - el.offsetWidth - 8))}px`;
    };
    place();
    const watch = new ResizeObserver(place);
    if (ref.current) watch.observe(ref.current);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchor]);
  useEffect(() => {
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && close.current();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      close.current();
    };
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus({ preventScroll: true });
    window.addEventListener("mousedown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("mousedown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, []);
  return createPortal(
    // React passes events up to the cell this belongs to: keep them here.
    <div ref={ref} role="dialog" aria-label={label} tabIndex={-1} className="gauge-pop fixed z-50 overflow-y-auto p-2 text-sm outline-none" style={{ width, maxWidth: "calc(100vw - 16px)", maxHeight: "min(70vh, 480px)" }} onClick={stop} onKeyDown={stop} onMouseDown={stop} onDoubleClick={stop} onPaste={stop} onContextMenu={stop}>
      {children}
    </div>,
    document.body,
  );
}

export const box = "min-w-0 rounded-md border border-[var(--border)] bg-[var(--chip)] px-2 py-1 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]";
/** For <select>: its list is drawn by the system, so it needs a solid ground. */
export const choice = "min-w-0 rounded-md border border-[var(--border)] bg-[var(--menu)] px-1.5 py-1 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]";

export function Item({ children, danger, disabled, onPick }: { children: ReactNode; danger?: boolean; disabled?: boolean; onPick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onPick} className={`block w-full rounded px-2 py-1 text-left text-sm hover:bg-[var(--chip)] focus-visible:bg-[var(--chip)] focus-visible:outline-none disabled:opacity-40 ${danger ? "text-[var(--bad)]" : "text-[var(--ink)]"}`}>
      {children}
    </button>
  );
}

/** Delete; with something to lose (`ask`), only on the second press. */
export function DeleteItem({ ask, onPick }: { ask: boolean; onPick: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <Item danger onPick={() => (ask && !sure ? setSure(true) : onPick())}>
      {sure ? "Sure? Delete" : "Delete"}
    </Item>
  );
}

/** Something being typed: saved after a short pause, and whenever the box goes away, so leaving never loses it. */
export function useDraft(initial: string, save: (v: string) => void, delayMs = 300) {
  const [value, setValue] = useState(initial);
  const left = useRef<{ v: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const l = left.current;
    left.current = null;
    if (l) saveRef.current(l.v);
  }, []);
  const set = useCallback(
    (v: string) => {
      setValue(v);
      left.current = { v };
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, delayMs);
    },
    [flush, delayMs],
  );
  const cancel = useCallback(() => {
    clearTimeout(timer.current);
    left.current = null;
    saveRef.current(initial);
  }, [initial]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => left.current && e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      queueMicrotask(flush);
    };
  }, [flush]);
  return { value, set, flush, cancel };
}

export function DraftBox({ initial, save, label, placeholder, className = "", onEnter, autoFocus, inputMode }: { initial: string; save: (v: string) => void; label: string; placeholder?: string; className?: string; onEnter?: () => void; autoFocus?: boolean; inputMode?: "decimal" }) {
  const d = useDraft(initial, save);
  return (
    <input
      aria-label={label}
      placeholder={placeholder}
      autoFocus={autoFocus}
      inputMode={inputMode}
      onFocus={(e) => autoFocus && e.currentTarget.select()}
      value={d.value}
      onChange={(e) => d.set(e.target.value)}
      onBlur={d.flush}
      onKeyDown={(e) => {
        if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
        d.flush();
        onEnter?.();
      }}
      className={`${box} ${className}`}
    />
  );
}
