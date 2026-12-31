"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { popIn } from "../motion";
import { zoomStep, ZOOMS } from "./draw-queue";
import { Sheets, type PdfDoc } from "./Sheets";

const button = "grid h-9 min-w-9 place-items-center rounded-full px-2 text-[var(--muted)] hover:bg-[var(--chip)] hover:text-[var(--ink)] disabled:opacity-40";

/** A PDF over the whole window, for reading: + and − zoom, 0 goes back to fitting, Esc closes. */
export function ReadingView({ doc, title, onClose }: { doc: PdfDoc; title: string; onClose(): void }) {
  const box = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [reading, setReading] = useState(1);

  useEffect(() => {
    const before = document.activeElement;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    box.current?.querySelector<HTMLElement>("[role=region]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.metaKey || e.ctrlKey || e.altKey) return;
      else if (e.key === "+" || e.key === "=") setZoom((z) => zoomStep(z, 1));
      else if (e.key === "-") setZoom((z) => zoomStep(z, -1));
      else if (e.key === "0") setZoom(1);
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = overflow;
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, [onClose]);

  return createPortal(
    <div ref={popIn} data-motion="fade" className="fixed inset-0 z-50 bg-[var(--bg)] text-[var(--ink)]">
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} className="flex h-full flex-col">
        <header className="flex items-center gap-3 border-b border-[var(--border)] px-4 py-2 text-sm md:px-6">
          <p className="min-w-0 flex-1 truncate font-serif text-lg">{title}</p>
          <p className="shrink-0 tabular-nums text-[var(--muted)]" aria-live="polite">
            {reading} of {doc.numPages}
          </p>
          <div className="flex shrink-0 items-center">
            <button type="button" className={button} aria-label="Zoom out" title="Zoom out (−)" disabled={zoom <= ZOOMS[0]} onClick={() => setZoom((z) => zoomStep(z, -1))}>
              −
            </button>
            <button type="button" className={`${button} w-14 tabular-nums`} aria-label="Fit" title="Fit (0)" onClick={() => setZoom(1)}>
              {Math.round(zoom * 100)}%
            </button>
            <button type="button" className={button} aria-label="Zoom in" title="Zoom in (+)" disabled={zoom >= ZOOMS.at(-1)!} onClick={() => setZoom((z) => zoomStep(z, 1))}>
              +
            </button>
          </div>
          <button type="button" className={button} aria-label="Close" title="Close (Esc)" onClick={onClose}>
            ✕
          </button>
        </header>
        <Sheets doc={doc} zoom={zoom} widest={1100} onReading={setReading} label={title} className="min-h-0 flex-1 overscroll-contain px-4 py-6 md:px-8" />
      </div>
    </div>,
    document.body,
  );
}
