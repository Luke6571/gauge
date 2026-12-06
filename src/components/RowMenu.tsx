"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { kindWord, type ParticleKind } from "@/lib/particles";

export type RowAction = { add: ParticleKind } | "rename" | "symbol" | "colour" | "font" | "hide" | "delete";

/** A sidebar row's ⋯ menu: add what fits inside, rename, symbol, a field's looks, and delete (in red). */
export function RowMenu({ anchor, kinds, field, onPick, onClose }: { anchor: DOMRect; kinds: ParticleKind[]; field?: { hidden: boolean }; onPick: (a: RowAction) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>("[role=menuitem]")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && onClose();
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [onClose]);

  const item = (label: string, a: RowAction, danger = false) => (
    <button
      key={label}
      type="button"
      role="menuitem"
      onClick={() => onPick(a)}
      className={`block w-full rounded px-3 py-1 text-left text-sm hover:bg-[var(--chip)] focus:bg-[var(--chip)] focus:outline-none ${danger ? "text-red-500" : "text-[var(--ink)]"}`}
    >
      {label}
    </button>
  );
  return createPortal(
    <div ref={ref} role="menu" className="gauge-pop fixed z-50 w-44 p-1" style={{ top: anchor.bottom + 2, left: Math.min(anchor.left, window.innerWidth - 184) }}>
      {kinds.map((k) => item(`Add ${kindWord(k)}`, { add: k }))}
      {kinds.length > 0 && <hr className="my-1 border-[var(--border)]" />}
      {item("Rename", "rename")}
      {item("Symbol", "symbol")}
      {field && (
        <>
          {item("Colour", "colour")}
          {item("Font", "font")}
          {item(field.hidden ? "Show on the map" : "Hide from the map", "hide")}
        </>
      )}
      {item("Delete", "delete", true)}
    </div>,
    document.body,
  );
}
