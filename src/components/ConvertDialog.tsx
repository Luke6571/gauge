"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { popIn } from "./motion";
import { useHold } from "./use-hold";
import { KIND_LABEL, type ParticleKind } from "@/lib/particles";
import { ParticleGlyph } from "./ParticleGlyph";

export type Conversion = { title: string; from: ParticleKind; to: ParticleKind; where: string };

/** Asks before a drop changes a particle's kind: "Quark Span → Lepton Span", and where it lands. */
export function ConvertDialog({ change, onConfirm, onCancel }: { change: Conversion; onConfirm: () => void; onCancel: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useHold(box);
  useLayoutEffect(() => popIn(box.current), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const side = (kind: ParticleKind) => (
    <span className="inline-flex items-center gap-1.5">
      <ParticleGlyph kind={kind} size={12} />
      {KIND_LABEL[kind]} {change.title}
    </span>
  );
  return createPortal(
    <div ref={popIn} data-motion="fade" className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onMouseDown={onCancel}>
      <div ref={box} role="dialog" aria-modal="true" aria-label="Change particle?" className="gauge-pop gauge-ask space-y-3" onMouseDown={(e) => e.stopPropagation()}>
        <h2 className="font-serif text-lg">Change particle?</h2>
        <p className="flex flex-wrap items-center gap-2">
          {side(change.from)} <span className="text-[var(--muted)]">→</span> {side(change.to)}
        </p>
        <p className="text-[var(--muted)]">in {change.where}</p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="gauge-skip">
            Cancel
          </button>
          <button type="button" autoFocus onClick={onConfirm} className="gauge-do">
            Confirm
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
