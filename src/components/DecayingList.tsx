"use client";

import Link from "next/link";
import type { Decaying } from "@/lib/halflife";
import { fieldColour } from "@/lib/theme";
import { Excite } from "./Excite";
import { ParticleGlyph } from "./ParticleGlyph";
import { useSurfaceTheme } from "./use-theme";

/** Particles whose half-life has run down: excite them to bring them back. */
export function DecayingList({ items, fieldOrder }: { items: Decaying[]; fieldOrder: string[] }) {
  const theme = useSurfaceTheme();
  return (
    <section aria-label="Decaying" className="space-y-2">
      <h2 className="font-serif text-lg">Decaying</h2>
      {items.length ? (
        <ul className="divide-y divide-[var(--border)] rounded border border-[var(--border)]">
          {items.map((d) => {
            const colour = fieldColour(d.field.colour, Math.max(0, fieldOrder.indexOf(d.field.id)), theme);
            return (
              <li key={d.id} className="flex items-center gap-2 px-3 py-2" style={{ opacity: 0.55 + 0.45 * d.state.freshness }}>
                <ParticleGlyph kind={d.kind} colour={colour} />
                <Link href={`/node/${d.id}`} className="flex-1 truncate hover:underline">
                  {d.title}
                </Link>
                <span className="text-xs text-[var(--muted)]">{d.field.title}</span>
                <span className="w-10 text-right font-mono text-xs text-[var(--muted)]">{Math.round(d.state.freshness * 100)}%</span>
                <Excite id={d.id} initial={d.state} compact />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-[var(--muted)]">Nothing is decaying.</p>
      )}
    </section>
  );
}
