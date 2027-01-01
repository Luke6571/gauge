"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { popIn } from "./motion";
import { renderTex } from "./editor/math";
import { TexInput } from "./TexInput";
import { useHold } from "./use-hold";

/** A particle's symbol as LaTeX, with the rendered result beside it (like the inline maths box). Empty removes it. */
export function SymbolBox({ tex, anchor, onSave, onCancel }: { tex: string; anchor: DOMRect; onSave: (tex: string) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(tex);
  const box = useRef<HTMLDivElement>(null);
  useHold(box);
  const [top, setTop] = useState(anchor.bottom + 4);
  const preview = useMemo(() => renderTex(draft), [draft]);
  useLayoutEffect(() => popIn(box.current), []);
  useLayoutEffect(() => {
    const h = box.current?.offsetHeight ?? 0;
    if (anchor.bottom + 4 + h > window.innerHeight) setTop(Math.max(8, anchor.top - 4 - h));
  }, [anchor]);

  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-label="Symbol"
      className="gauge-pop fixed z-50 flex max-w-[calc(100vw-16px)] items-center gap-3 p-2"
      style={{ top, left: Math.max(8, Math.min(anchor.left, window.innerWidth - 380)) }}
      onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), onCancel())}
    >
      <TexInput
        autoFocus
        aria-label="LaTeX"
        value={draft}
        placeholder="\psi"
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onSave(draft.trim());
          }
        }}
        className="w-36 shrink-0"
      />
      <div data-testid="symbol-preview" className="min-w-10 overflow-x-auto text-[var(--ink)]">
        {"html" in preview ? (
          draft.trim() ? <span dangerouslySetInnerHTML={{ __html: preview.html }} /> : <span className="text-sm text-[var(--muted)]">None</span>
        ) : (
          <span className="text-xs text-[var(--bad)]">{preview.error.replace(/^KaTeX parse error: /, "")}</span>
        )}
      </div>
      <button type="button" onClick={() => onSave(draft.trim())} className="gauge-do text-sm">
        Done
      </button>
    </div>,
    document.body,
  );
}
