"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { listInteractionsAction } from "@/app/actions";
import type { Interaction } from "@/lib/interactions";
import { INTERACTION_COLOUR } from "@/lib/particles";
import { popIn } from "./motion";
import { LineSample } from "./map/LineSample";

/** Fired (with the particle's id) when its text was saved, so its summary re-reads what the text made. */
export const INTERACTIONS_CHANGED = "gauge:interactions-changed";

/** Scroll to the words in this note that make an interaction, and flash them. */
function showWords(blockId: string) {
  const el = document.querySelector<HTMLElement>(`[data-id="${CSS.escape(blockId)}"]`);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.classList.add("gauge-flash");
  setTimeout(() => el.classList.remove("gauge-flash"), 1400);
}

/** "2 interactions": a button that opens the list of a particle's interactions, both ways. They all come from highlighted words; the line's colour says the kind. */
export function Interactions({ nodeId, initial }: { nodeId: string; initial: Interaction[] }) {
  const [list, setList] = useState(initial);

  useEffect(() => {
    const onChange = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== nodeId) return;
      void listInteractionsAction(nodeId).then((res) => res.ok && setList(res.data));
    };
    window.addEventListener(INTERACTIONS_CHANGED, onChange);
    return () => window.removeEventListener(INTERACTIONS_CHANGED, onChange);
  }, [nodeId]);

  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  return (
    <div ref={box} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex h-8 items-center rounded px-2 font-sans text-sm text-[var(--muted)] hover:bg-[var(--chip)] hover:text-[var(--ink)]"
      >
        {list.length === 1 ? "1 interaction" : `${list.length} interactions`}
      </button>
      {open && (
        <div ref={popIn} role="dialog" aria-label="Interactions" className="gauge-pop absolute right-0 top-full z-50 mt-1 max-h-[60vh] w-72 max-w-[calc(100vw-5rem)] overflow-y-auto px-3 py-2 font-sans text-[15px]">
          {list.length ? (
            <ul className="space-y-0.5">
              {list.map((i) => (
                <li key={i.id} className="flex min-h-9 items-center gap-2">
                  <span className="w-14 shrink-0" aria-hidden="true">
                    <LineSample kind={i.kind} colour={INTERACTION_COLOUR[i.kind]} />
                  </span>
                  <span className={i.direction === "out" ? "sr-only" : "text-[var(--muted)]"}>{i.direction === "out" ? "→" : "←"}</span>
                  {i.direction === "out" && i.blockId ? (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        showWords(i.blockId!);
                      }}
                      title={i.text ? `“${i.text}”` : undefined}
                      className="min-w-0 text-left leading-snug hover:underline"
                    >
                      {i.other.title}
                    </button>
                  ) : (
                    <Link href={`/node/${i.other.id}`} title={i.text ? `“${i.text}”` : undefined} className="min-w-0 leading-snug hover:underline">
                      {i.other.title}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-1 text-sm text-[var(--muted)]">No interactions yet. Highlight words and choose Interact.</p>
          )}
        </div>
      )}
    </div>
  );
}
