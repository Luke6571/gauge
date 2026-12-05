"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { listInteractionsAction } from "@/app/actions";
import type { Interaction } from "@/lib/interactions";
import { INTERACTION_COLOUR } from "@/lib/particles";
import { LineSample } from "./map/LineSample";
import { ParticleGlyph } from "./ParticleGlyph";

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

  return (
    <section aria-label="Interactions" className="space-y-1.5">
      <h2 className="font-mono text-xs uppercase tracking-wide text-[var(--muted)]">Interactions · {list.length}</h2>
      {list.length ? (
        <ul className="space-y-0.5 text-sm">
          {list.map((i) => (
            <li key={i.id} className="flex items-center gap-2">
              <span className="w-10 shrink-0" aria-hidden="true">
                <LineSample kind={i.kind} colour={INTERACTION_COLOUR[i.kind]} />
              </span>
              <span className="ml-2 w-3 text-[var(--muted)]">{i.direction === "out" ? "→" : "←"}</span>
              <ParticleGlyph kind={i.other.kind} size={12} />
              {i.direction === "out" && i.blockId ? (
                <button type="button" onClick={() => showWords(i.blockId!)} title={i.text ? `“${i.text}”` : undefined} className="truncate text-left hover:underline">
                  {i.other.title}
                </button>
              ) : (
                <Link href={`/node/${i.other.id}`} title={i.text ? `“${i.text}”` : undefined} className="truncate hover:underline">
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
