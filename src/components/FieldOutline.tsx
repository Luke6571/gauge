"use client";

import Link from "next/link";
import type { OutlineItem } from "@/lib/fields";
import { Going } from "./Onward";
import { ParticleGlyph } from "./ParticleGlyph";

/** Everything in a field at a glance, set like the contents of a book: each hadron heads its quarks, in as many columns as fit. Every name opens its note. */
export function FieldOutline({ items, colour }: { items: OutlineItem[]; colour: string }) {
  if (!items.length)
    return (
      <section aria-label="Contents">
        <p className="text-[var(--muted)]">Nothing in this field yet.</p>
      </section>
    );
  const inside = (list: OutlineItem[]) => (
    <ul>
      {list.map((i) => (
        <li key={i.id}>
          <Link href={`/node/${i.id}`} className="gauge-entry">
            <ParticleGlyph kind={i.kind} size={i.kind === "neutrino" ? 11 : 12} colour={colour} />
            <span>{i.title}</span>
            <Going />
          </Link>
          {i.children.length > 0 && inside(i.children)}
        </li>
      ))}
    </ul>
  );
  return (
    <section aria-label="Contents" className="gauge-contents" style={{ "--row": colour } as React.CSSProperties}>
      {items.map((i) => (
        <div key={i.id} className="gauge-chapter gauge-lamp">
          <Link href={`/node/${i.id}`} className="gauge-chapter-name">
            <ParticleGlyph kind={i.kind} size={18} colour={colour} />
            <span>{i.title}</span>
            <Going />
          </Link>
          {i.children.length > 0 && inside(i.children)}
        </div>
      ))}
    </section>
  );
}
