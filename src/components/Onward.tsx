"use client";

import Link, { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";
import { ParticleGlyph } from "./ParticleGlyph";
import { neighbours, seeParticles, useParticles, type Seen } from "./particles-store";
import { rememberVisit } from "./recent";
import { typing } from "./typing";
import { useTheme } from "./use-theme";

/** At the foot of a note: what comes before and after it in its field. [ and ] go there too, unless someone is writing. */
export function Onward({ id }: { id: string }) {
  const router = useRouter();
  const theme = useTheme();
  const nodes = useParticles();
  const { before, after } = useMemo(() => neighbours(seeParticles(nodes, theme), id), [nodes, theme, id]);

  useEffect(() => rememberVisit(id), [id]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || typing(document.activeElement) || document.querySelector("[aria-modal=true]")) return;
      const to = e.key === "[" ? before : e.key === "]" ? after : null;
      if (!to) return;
      e.preventDefault();
      router.push(`/node/${to.id}`);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [before, after, router]);

  if (!before && !after) return null;
  return (
    <nav aria-label="Previous and next" className="gauge-onward">
      {before ? <Way to={before} word="Previous" /> : <span />}
      {after && <Way to={after} word="Next" />}
    </nav>
  );
}

function Way({ to, word }: { to: Seen; word: "Previous" | "Next" }) {
  return (
    <Link href={`/node/${to.id}`} data-way={word} style={{ "--row": to.colour } as React.CSSProperties}>
      <span className="text-sm text-[var(--muted)]">{word}</span>
      <span className="flex gap-2 font-serif text-xl leading-snug">
        <span className="mt-[0.44em]"><ParticleGlyph kind={to.kind} size={14} colour={to.colour} /></span>
        <span>
          {to.title}
          <Going />
        </span>
      </span>
    </Link>
  );
}

/** A small pulse beside a link whose note is on its way. */
export function Going() {
  return useLinkStatus().pending ? <span role="status" aria-label="Opening" className="gauge-going" /> : null;
}
