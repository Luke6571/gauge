"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { listInteractionsAction } from "@/app/actions";
import type { Interaction } from "@/lib/interactions";
import { INTERACTION_COLOUR } from "@/lib/particles";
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

/** A summary of a particle's interactions, both ways. They all come from highlighted words; the line's colour says the kind. */
export function Interactions({ nodeId, initial, margin = false }: { nodeId: string; initial: Interaction[]; margin?: boolean }) {
  const [list, setList] = useState(initial);

  useEffect(() => {
    const onChange = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== nodeId) return;
      void listInteractionsAction(nodeId).then((res) => res.ok && setList(res.data));
    };
    window.addEventListener(INTERACTIONS_CHANGED, onChange);
    return () => window.removeEventListener(INTERACTIONS_CHANGED, onChange);
  }, [nodeId]);

  // On a wide screen each line sits in the margin, level with the words that make it.
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = box.current;
    const main = el?.closest("main");
    if (!margin || !el || !main) return;
    const place = () => {
      const top = el.getBoundingClientRect().top;
      let free = 0;
      const rows = [...el.querySelectorAll<HTMLElement>("li")].map((li) => {
        const words = li.dataset.block && main.querySelector(`[data-id="${CSS.escape(li.dataset.block)}"]`);
        const r = words ? words.getBoundingClientRect() : null;
        return { li, y: r ? r.top + Math.min(r.height, 160) / 2 - top - li.offsetHeight / 2 : Infinity };
      });
      const text = main.querySelector(".bn-editor")?.getBoundingClientRect().top;
      free = text ? text - top : 0;
      for (const { li, y } of rows.sort((a, b) => a.y - b.y)) {
        const at = Math.max(free, y === Infinity ? free : y);
        li.style.setProperty("--y", `${Math.round(at)}px`);
        free = at + li.offsetHeight + 4;
      }
    };
    place();
    const watch = new ResizeObserver(place);
    watch.observe(main);
    const grown = new MutationObserver(place);
    grown.observe(main, { childList: true, subtree: true });
    return () => {
      watch.disconnect();
      grown.disconnect();
    };
  }, [margin, list]);

  return (
    <section ref={box} aria-label="Interactions" className={`space-y-1.5 ${margin ? "gauge-margin" : ""}`}>
      <h2 className="text-sm text-[var(--muted)]">{list.length === 1 ? "1 interaction" : `${list.length} interactions`}</h2>
      {list.length ? (
        <ul className="space-y-0.5">
          {list.map((i) => (
            <li key={i.id} data-block={i.direction === "out" ? (i.blockId ?? undefined) : undefined} className="flex min-h-9 items-center gap-2">
              <span className="w-14 shrink-0" aria-hidden="true">
                <LineSample kind={i.kind} colour={INTERACTION_COLOUR[i.kind]} />
              </span>
              <span className={i.direction === "out" ? "sr-only" : "text-[var(--muted)]"}>{i.direction === "out" ? "→" : "←"}</span>
              {i.direction === "out" && i.blockId ? (
                <button type="button" onClick={() => showWords(i.blockId!)} title={i.text ? `“${i.text}”` : undefined} className="min-w-0 text-left leading-snug hover:underline">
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
        <p className="text-sm text-[var(--muted)]">No interactions yet. Highlight words and choose Interact.</p>
      )}
    </section>
  );
}
