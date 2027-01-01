"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Going } from "./Onward";
import { ParticleGlyph } from "./ParticleGlyph";
import { seeParticles, useParticles } from "./particles-store";
import { useRecent } from "./recent";
import { useTheme } from "./use-theme";

/** Home: the last few notes opened in this browser, newest first. */
export function PickUp() {
  const theme = useTheme();
  const nodes = useParticles();
  const recent = useRecent();
  const last = useMemo(() => {
    const byId = new Map(seeParticles(nodes, theme).map((s) => [s.id, s]));
    return recent.flatMap((id) => byId.get(id) ?? []).slice(0, 3);
  }, [nodes, theme, recent]);
  if (!last.length) return null;
  return (
    <nav aria-label="Read last" className="gauge-pickup">
      <span className="text-[var(--muted)]">Pick up at</span>
      {last.map((s) => (
        <Link key={s.id} href={`/node/${s.id}`} style={{ "--row": s.colour } as React.CSSProperties}>
          <ParticleGlyph kind={s.kind} size={13} colour={s.colour} />
          <span className="truncate">{s.title}</span>
          <Going />
        </Link>
      ))}
    </nav>
  );
}
