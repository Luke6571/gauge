"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { KIND_LABEL, type ParticleKind } from "@/lib/particles";
import { Glimpse } from "../Glimpse";
import { popIn } from "../motion";
import { ParticleGlyph } from "../ParticleGlyph";
import { SymbolTex } from "../SymbolTex";

export type CardInfo = { id?: string; title: string; symbol: string | null; kind: ParticleKind; path: string[] };

const SHOW_MS = 300;
const HIDE_MS = 120;

/** Where a particle lives and how its note starts: shown under highlighted words after a short hover. */
export function ParticleCard({ info, anchor, onEnter, onLeave }: { info: CardInfo; anchor: DOMRect; onEnter: () => void; onLeave: () => void }) {
  const below = typeof window === "undefined" || anchor.bottom + 230 < window.innerHeight;
  const left = typeof window === "undefined" ? 0 : Math.max(8, Math.min(anchor.left, window.innerWidth - 366));
  return createPortal(
    <div
      ref={popIn}
      role="tooltip"
      className="gauge-pop fixed z-50 w-[22rem] max-w-[92vw] px-4 py-3 text-sm"
      style={below ? { top: anchor.bottom + 6, left } : { bottom: window.innerHeight - anchor.top + 6, left }}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
    >
      <div className="flex items-center gap-2 font-medium">
        <ParticleGlyph kind={info.kind} size={12} />
        <span>{info.title}</span>
        {info.symbol && <SymbolTex tex={info.symbol} className="text-[var(--muted)]" />}
        <span className="ml-auto pl-3 font-mono text-[10px] uppercase tracking-wide text-[var(--muted)]">{KIND_LABEL[info.kind]}</span>
      </div>
      {info.path.length > 0 && <div className="mt-0.5 text-xs text-[var(--muted)]">{info.path.join(" › ")}</div>}
      {info.id && info.kind !== "field" && <Glimpse id={info.id} wait={0} className="mt-2 font-serif text-[15px] leading-snug" />}
    </div>,
    document.body,
  );
}

/** Wraps highlighted words: hovering them (or the card) keeps the card open. */
export function useHoverCard(info: CardInfo | undefined) {
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => clear, []);
  const enter = (el: HTMLElement) => {
    if (!info) return;
    clear();
    if (!anchor) timer.current = setTimeout(() => setAnchor(el.getBoundingClientRect()), SHOW_MS);
  };
  const leave = () => {
    clear();
    timer.current = setTimeout(() => setAnchor(null), HIDE_MS);
  };
  const card: ReactNode =
    info && anchor ? <ParticleCard info={info} anchor={anchor} onEnter={clear} onLeave={leave} /> : null;
  return { enter, leave, card };
}
