"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { popIn } from "./motion";
import { useHold } from "./use-hold";
import { FONTS, type FontId } from "@/lib/theme";

/** A small box beside a ⋯ button; Escape or a click elsewhere closes it. */
export function Box({ label, anchor, width, onClose, children }: { label: string; anchor: DOMRect; width: number; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useHold(box);
  const [top, setTop] = useState(anchor.bottom + 4);
  useLayoutEffect(() => popIn(box.current), []);
  useLayoutEffect(() => {
    const h = box.current?.offsetHeight ?? 0;
    if (anchor.bottom + 4 + h > window.innerHeight - 8) setTop(Math.max(8, window.innerHeight - 8 - h));
  }, [anchor]);
  useEffect(() => {
    box.current?.querySelector<HTMLInputElement>("input:checked, input")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && onClose();
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [onClose]);
  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-label={label}
      className="gauge-pop fixed z-50 max-h-[calc(100vh-16px)] overflow-y-auto p-2 text-sm"
      style={{ top, width, left: Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8)) }}
    >
      {children}
    </div>,
    document.body,
  );
}

/** A field's colour: any shade, or back to the palette's. */
export function ColourBox({ colour, chosen, anchor, onPick, onClose }: { colour: string; chosen: boolean; anchor: DOMRect; onPick: (c: string | null) => void; onClose: () => void }) {
  return (
    <Box label="Colour" anchor={anchor} width={200} onClose={onClose}>
      <label className="flex cursor-pointer items-center gap-2 pointer-coarse:min-h-11">
        <input type="color" aria-label="Field colour" value={colour} onChange={(e) => onPick(e.target.value)} className="h-7 w-9 cursor-pointer rounded border border-[var(--border)] bg-transparent" />
        Pick a colour
      </label>
      {chosen && (
        <button type="button" onClick={() => onPick(null)} className="gauge-skip mt-1 w-full">
          Use palette colour
        </button>
      )}
    </Box>
  );
}

/** Which fonts a field is set in. Each choice is shown in its own. */
export function FontBox({ value, anchor, onPick, onClose }: { value: FontId; anchor: DOMRect; onPick: (id: FontId) => void; onClose: () => void }) {
  return (
    <Box label="Font" anchor={anchor} width={300} onClose={onClose}>
      {FONTS.map((f) => (
        <label key={f.id} data-font={f.id} className="flex cursor-pointer items-center gap-3 rounded px-2 py-1 hover:bg-[var(--chip)] has-checked:bg-[var(--chip)]">
          <input type="radio" name="font" value={f.id} checked={value === f.id} onChange={() => onPick(f.id)} />
          <span className="min-w-0">
            <span className="block font-serif text-base font-semibold">{f.name}</span>
            <span className="block text-xs text-[var(--muted)]">{f.about}</span>
          </span>
        </label>
      ))}
    </Box>
  );
}
