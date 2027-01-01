"use client";

import { useEffect, useState } from "react";
import { glimpseAction } from "@/app/actions";
import type { Glimpse as Look, Piece } from "@/lib/glimpse";
import { SymbolTex } from "./SymbolTex";

const kept = new Map<string, { at: number; look: Promise<Look | null | "missed"> }>();
const FRESH = 60_000;

function look(id: string) {
  const had = kept.get(id);
  if (had && Date.now() - had.at < FRESH) return had.look;
  const asked = glimpseAction(id).then((r) => (r.ok ? r.data : ("missed" as const)), () => "missed" as const);
  // One that failed isn't kept: the next look asks again.
  void asked.then((l) => l === "missed" && kept.delete(id));
  kept.set(id, { at: Date.now(), look: asked });
  return asked;
}

/** Words with their maths set; `mark` are words to pick out. */
export function Pieces({ of, mark = [] }: { of: Piece[]; mark?: string[] }) {
  const re = mark.length ? new RegExp(`(${mark.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi") : null;
  return of.map((p, i) =>
    p.tex ? (
      <SymbolTex key={i} tex={p.s} />
    ) : (
      <span key={i}>{re ? p.s.split(re).map((s, k) => (k % 2 ? <mark key={k} className="gauge-mark">{s}</mark> : s)) : p.s}</span>
    ),
  );
}

/** The start of a particle's note: its first sentence and first formula. Asked for after a short pause, and kept for a minute. */
export function Glimpse({ id, wait = 90, className = "" }: { id: string; wait?: number; className?: string }) {
  const [got, setGot] = useState<{ id: string; look: Look | null | "missed" } | null>(null);
  useEffect(() => {
    let here = true;
    const t = setTimeout(() => void look(id).then((l) => here && setGot({ id, look: l })), wait);
    return () => {
      here = false;
      clearTimeout(t);
    };
  }, [id, wait]);
  if (got?.id !== id)
    return (
      <div className={`gauge-bones ${className}`} aria-hidden="true">
        <i /> <i /> <i style={{ width: "60%" }} />
      </div>
    );
  const { look: l } = got;
  if (l === "missed") return <p className={`text-[var(--muted)] ${className}`}>Couldn’t look inside just now.</p>;
  if (!l || (!l.words.length && !l.formula)) return <p className={`text-[var(--muted)] ${className}`}>Nothing written yet.</p>;
  return (
    <div className={className}>
      <p>
        <Pieces of={l.words} />
      </p>
      {l.formula && (
        <div className="gauge-formula">
          <SymbolTex tex={`\\displaystyle ${l.formula}`} />
        </div>
      )}
    </div>
  );
}
