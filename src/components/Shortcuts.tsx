"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toggleFocus } from "./focus-mode";
import { popIn } from "./motion";
import { typing } from "./typing";

export const OPEN_SHORTCUTS = "gauge:open-shortcuts";

const LIST: [string, [string[], string][]][] = [
  ["Getting around", [[["⌘", "K"], "Find anything"], [["["], "Previous"], [["]"], "Next"], [["⌘", "\\"], "Show or hide the sidebar"], [["?"], "These shortcuts"]]],
  ["On the map", [[["S"], "Zoom in"], [["A"], "Zoom out"], [["←", "↑", "→", "↓"], "Move"]]],
  ["Writing", [[["/"], "Add a block"], [["$"], "Maths in a line"], [["⌘", "B"], "Bold"], [["⌘", "I"], "Italic"], [["⇧", "↵"], "New line in the same block"], [["⌘", "Z"], "Undo"]]],
];

export const Keys = ({ keys }: { keys: string[] }) => (
  <span className="inline-flex shrink-0 gap-1">
    {keys.map((k) => (
      <kbd key={k} className="gauge-key">
        {k}
      </kbd>
    ))}
  </span>
);

/** ⌘\ hides the sidebar anywhere; ? lists the shortcuts. */
export function Shortcuts() {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const show = () => {
      back.current = document.activeElement as HTMLElement | null;
      setOpen(true);
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key === "\\") {
        e.preventDefault();
        toggleFocus();
      } else if (e.key === "?" && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(document.activeElement)) {
        e.preventDefault();
        show();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_SHORTCUTS, show);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_SHORTCUTS, show);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    button.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      back.current?.focus();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div ref={popIn} data-motion="fade" className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/40 p-4" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div ref={popIn} role="dialog" aria-modal="true" aria-label="Shortcuts" className="gauge-pop w-[min(46rem,94vw)] px-7 pb-2 pt-5">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-2xl">Shortcuts</h2>
          <button ref={button} type="button" aria-label="Close" onClick={() => setOpen(false)} className="grid h-9 w-9 place-items-center rounded-full text-[var(--muted)] hover:bg-[var(--chip)] hover:text-[var(--ink)]">
            ✕
          </button>
        </div>
        <div className="mt-3 gap-x-10 sm:columns-2">
          {LIST.map(([name, rows]) => (
            <section key={name} className="mb-6 break-inside-avoid">
              <h3 className="text-sm text-[var(--accent)]">{name}</h3>
              <dl className="mt-1.5">
                {rows.map(([keys, what]) => (
                  <div key={what} className="flex min-h-9 items-center justify-between gap-4 border-b border-[var(--border)] text-[15px] last:border-0">
                    <dt>{what}</dt>
                    <dd>
                      <Keys keys={keys} />
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
