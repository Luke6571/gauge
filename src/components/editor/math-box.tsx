"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { renderTex } from "./math";

type Props = {
  tex: string;
  /** Where the equation sits on screen: the box floats under it (above when there's no room). */
  anchor: DOMRect;
  onSave: (tex: string) => void;
  onCancel: () => void;
};

/** A small box to type an inline equation's LaTeX, with the rendered result beside it, like Notion. */
export function MathBox({ tex, anchor, onSave, onCancel }: Props) {
  const [draft, setDraft] = useState(tex);
  const done = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(anchor.bottom + 6);
  const preview = useMemo(() => renderTex(draft), [draft]);

  useLayoutEffect(() => {
    const h = box.current?.offsetHeight ?? 0;
    if (anchor.bottom + 6 + h > window.innerHeight) setTop(Math.max(8, anchor.top - 6 - h));
  }, [anchor]);

  const finish = (save: boolean) => {
    if (done.current) return;
    done.current = true;
    if (save) onSave(draft.trim());
    else onCancel();
  };

  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-label="Inline math"
      className="gauge-pop fixed z-50 flex items-center gap-3 p-2"
      style={{ top, left: Math.max(8, Math.min(anchor.left, window.innerWidth - 420)) }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <input
        autoFocus
        aria-label="LaTeX"
        value={draft}
        placeholder="x^2 + y^2"
        spellCheck={false}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            finish(true);
          } else if (e.key === "Escape") {
            e.preventDefault();
            finish(false);
          }
        }}
        onBlur={() => finish(true)}
        className="w-56 rounded border border-[var(--border)] bg-[var(--chip)] px-2 py-1 font-mono text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]"
      />
      <div data-testid="math-preview" className="min-w-16 max-w-80 overflow-x-auto text-[var(--ink)]">
        {"html" in preview ? (
          draft.trim() ? <span dangerouslySetInnerHTML={{ __html: preview.html }} /> : <span className="text-sm text-[var(--muted)]">Preview</span>
        ) : (
          <span className="text-xs text-red-400" title={preview.error}>
            {preview.error.replace(/^KaTeX parse error: /, "")}
          </span>
        )}
      </div>
    </div>,
    document.body,
  );
}
