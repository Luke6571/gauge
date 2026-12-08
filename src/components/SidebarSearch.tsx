"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ParticleKind } from "@/lib/particles";
import { searchParticles } from "./sidebar-tree";
import type { GraphNode } from "@/lib/types";
import { ParticleGlyph } from "./ParticleGlyph";

/** "Search particles", above the fields: while there are words in it, the matches take the tree's place. */
export function SidebarSearch({ nodes, look, children }: { nodes: GraphNode[]; look: (id: string) => { kind: ParticleKind; colour: string }; children: React.ReactNode }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const found = query.trim() ? searchParticles(nodes, query) : null;
  const at = Math.min(active, Math.max(0, (found?.length ?? 0) - 1));
  return (
    <>
      <input
        type="search"
        aria-label="Search particles"
        placeholder="Search particles"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setQuery("");
          if (!found?.length) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setActive(Math.max(0, Math.min(found.length - 1, at + (e.key === "ArrowDown" ? 1 : -1))));
          } else if (e.key === "Enter") {
            setQuery("");
            router.push(`/node/${found[at].id}`);
          }
        }}
        className="mb-2 w-full rounded-full border border-transparent bg-[var(--chip)] px-3.5 py-1.5 text-[15px] text-[var(--ink)] outline-none placeholder:text-[var(--muted)] focus:border-[var(--accent)]"
      />
      {!found ? (
        children
      ) : found.length ? (
        <ul aria-label="Found particles">
          {found.map((n, i) => {
            const { kind, colour } = look(n.id);
            return (
              <li key={n.id}>
                <Link
                  href={`/node/${n.id}`}
                  onClick={() => setQuery("")}
                  onMouseEnter={() => setActive(i)}
                  className={`flex items-start gap-2 rounded px-2 py-1 text-sm ${i === at ? "bg-[var(--chip)]" : ""}`}
                >
                  <span className="pt-1">
                    <ParticleGlyph kind={kind} size={12} colour={colour} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{n.title}</span>
                    {n.where && <span className="block truncate text-xs text-[var(--muted)]">{n.where}</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="px-2 py-1 text-sm text-[var(--muted)]">No matching particles</p>
      )}
    </>
  );
}
