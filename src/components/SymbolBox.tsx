"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { renderTex } from "./editor/math";

/** A particle's symbol as LaTeX, with the rendered result beside it (like the inline maths box). Empty removes it. */
export function SymbolBox({ tex, anchor, onSave, onCancel }: { tex: string; anchor: DOMRect; onSave: (tex: string) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(tex);
  const box = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(anchor.bottom + 4);
  const preview = useMemo(() => renderTex(draft), [draft]);
  useLayoutEffect(() => {
    const h = box.current?.offsetHeight ?? 0;
    if (anchor.bottom + 4 + h > window.innerHeight) setTop(Math.max(8, anchor.top - 4 - h));
  }, [anchor]);

  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-label="Symbol"
      className="gauge-pop fixed z-50 flex items-center gap-3 p-2"
      style={{ top, left: Math.max(8, Math.min(anchor.left, window.innerWidth - 380)) }}
      onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), onCancel())}
    >
      <input
        autoFocus
        aria-label="LaTeX"
        value={draft}
        placeholder="\psi"
        spellCheck={false}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onSave(draft.trim());
          }
        }}
        className="w-36 rounded border border-[var(--border)] bg-[var(--chip)] px-2 py-1 font-mono text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
      />
      <div data-testid="symbol-preview" className="min-w-10 text-[var(--ink)]">
        {"html" in preview ? (
          draft.trim() ? <span dangerouslySetInnerHTML={{ __html: preview.html }} /> : <span className="text-sm text-[var(--muted)]">None</span>
        ) : (
          <span className="text-xs text-red-400">{preview.error.replace(/^KaTeX parse error: /, "")}</span>
        )}
      </div>
      <button type="button" onClick={() => onSave(draft.trim())} className="rounded bg-[var(--accent)] px-2 py-1 text-sm text-white">
        Done
      </button>
    </div>,
    document.body,
  );
}
