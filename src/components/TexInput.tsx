"use client";

import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";

/**
 * A one-line box for LaTeX, with a thick cursor of its own: a browser's is a hairline that gets lost
 * among the braces. A hidden copy of the text up to the cursor puts the drawn one in its place.
 */
export function TexInput({ value, className = "", ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "value"> & { value: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [caret, setCaret] = useState<{ at: number; scroll: number } | null>(null);
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    const follow = () =>
      setCaret(document.activeElement === el && el.selectionStart === el.selectionEnd ? { at: el.selectionStart ?? 0, scroll: el.scrollLeft } : null);
    follow();
    const own = ["input", "keydown", "keyup", "mousedown", "mouseup", "focus", "blur", "select", "scroll"];
    // The cursor has only moved once the browser has handled the event.
    const later = () => requestAnimationFrame(follow);
    own.forEach((t) => el.addEventListener(t, later));
    document.addEventListener("selectionchange", later);
    return () => {
      own.forEach((t) => el.removeEventListener(t, later));
      document.removeEventListener("selectionchange", later);
    };
  }, []);
  return (
    <span className={`relative inline-block overflow-hidden font-mono text-sm pointer-coarse:text-base ${className}`}>
      <input
        ref={input}
        {...rest}
        value={value}
        spellCheck={false}
        className={`w-full rounded border border-[var(--border)] bg-[var(--chip)] px-2 py-1 text-[var(--ink)] outline-none focus:border-[var(--accent)] ${caret ? "caret-transparent" : ""}`}
      />
      {caret && (
        <span aria-hidden="true" data-testid="tex-caret" className="pointer-events-none absolute inset-y-0 left-[9px] flex items-center whitespace-pre" style={{ transform: `translateX(${-caret.scroll}px)` }}>
          <span className="invisible">{value.slice(0, caret.at)}</span>
          {/* Keyed by place, so it stays lit while moving. */}
          <span key={caret.at} className="gauge-caret" />
        </span>
      )}
    </span>
  );
}
