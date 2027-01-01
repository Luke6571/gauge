"use client";

import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ParticleGlyph } from "./ParticleGlyph";
import { seeParticles, useParticles } from "./particles-store";
import { still } from "./motion";
import { useTheme } from "./use-theme";

/** The header, except on the front page, which is one whole picture. It stays while a note scrolls under it, and then names the note. */
export function HeaderBar({ children }: { children: ReactNode }) {
  const path = usePathname();
  // First a ground, before anything reaches it; then the name, once the title is gone.
  const [ground, setGround] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => {
      setGround(window.scrollY > 8);
      setScrolled(window.scrollY > 130);
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [path]);
  if (path === "/login") return null;
  return (
    <div className="gauge-top" data-ground={ground || undefined} data-scrolled={scrolled || undefined}>
      {children}
      {path.startsWith("/node/") && <WhereAmI id={path.split("/")[2]} shown={scrolled} />}
    </div>
  );
}

/** The note's name in the middle of the header once its title has scrolled away; click to go back up. */
function WhereAmI({ id, shown }: { id: string; shown: boolean }) {
  const theme = useTheme();
  const nodes = useParticles();
  const me = useMemo(() => seeParticles(nodes, theme).find((s) => s.id === id), [nodes, theme, id]);
  if (!me) return null;
  return (
    <button type="button" tabIndex={shown ? 0 : -1} aria-hidden={!shown} title="Back to the top" className="gauge-whereami" onClick={() => window.scrollTo({ top: 0, behavior: still() ? "auto" : "smooth" })}>
      <ParticleGlyph kind={me.kind} size={14} colour={me.colour} />
      <span className="truncate">{me.title}</span>
    </button>
  );
}
