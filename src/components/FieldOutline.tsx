"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import type { OutlineItem } from "@/lib/fields";
import { ParticleGlyph } from "./ParticleGlyph";

const KEY = (id: string) => `gauge:outline:${id}`;
const CHANGED = "gauge:outline-changed";
const subscribe = (cb: () => void) => {
  window.addEventListener(CHANGED, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(CHANGED, cb);
    window.removeEventListener("storage", cb);
  };
};
const total = (items: OutlineItem[]): number => items.reduce((n, i) => n + 1 + total(i.children), 0);

/** Everything in a field at a glance: an indented outline, closed until opened (remembered here). Every name opens its page. */
export function FieldOutline({ fieldId, items, colour }: { fieldId: string; items: OutlineItem[]; colour: string }) {
  // Closed on the server and until this browser says otherwise.
  const open = useSyncExternalStore(subscribe, () => localStorage.getItem(KEY(fieldId)) === "1", () => false);
  const toggle = () => {
    localStorage.setItem(KEY(fieldId), open ? "0" : "1");
    window.dispatchEvent(new Event(CHANGED));
  };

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
    <section aria-label="Everything in this field" className="space-y-2">
      <button type="button" aria-expanded={open} onClick={toggle} className="flex items-center gap-2 font-serif text-lg hover:text-[var(--ink)]">
        <span className="w-4 font-sans text-sm text-[var(--muted)]">{open ? "▾" : "▸"}</span>
        Everything in this field · {total(items)}
      </button>
      {open &&
        (items.length ? (
          <div className="rounded border border-[var(--border)] py-1 text-sm">{list(items, 0)}</div>
        ) : (
          <p className="text-sm text-[var(--muted)]">Nothing in this field yet.</p>
        ))}
    </section>
  );
}
