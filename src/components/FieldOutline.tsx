"use client";

import Link from "next/link";
import type { OutlineItem } from "@/lib/fields";
import { ParticleGlyph } from "./ParticleGlyph";

/** Everything in a field at a glance: an indented outline, always shown, with no heading. Every name opens its page. */
export function FieldOutline({ items, colour }: { items: OutlineItem[]; colour: string }) {
  const list = (level: OutlineItem[], depth: number) => (
    <ul>
      {level.map((i) => (
        <li key={i.id}>
          <Link href={`/node/${i.id}`} className="flex items-center gap-2 rounded py-1 pr-2 hover:bg-[var(--chip)]" style={{ paddingLeft: depth * 16 + 8 }}>
            <ParticleGlyph kind={i.kind} size={i.kind === "neutrino" ? 10 : 12} colour={colour} />
            <span className="truncate">{i.title}</span>
          </Link>
          {i.children.length > 0 && list(i.children, depth + 1)}
        </li>
      ))}
    </ul>
  );

  return (
    <section aria-label="Contents">
      {items.length ? (
        <div className="rounded border border-[var(--border)] py-1 text-sm">{list(items, 0)}</div>
      ) : (
        <p className="text-sm text-[var(--muted)]">Nothing in this field yet.</p>
      )}
    </section>
  );
}
