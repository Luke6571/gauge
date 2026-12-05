"use client";

import Link from "next/link";
import { useRef, useState, type KeyboardEvent } from "react";
import { createParticleAction, renameNodeAction } from "@/app/actions";
import { ParticleGlyph } from "./ParticleGlyph";
import { TREE_CHANGED } from "./Sidebar";
import { SymbolTex } from "./SymbolTex";

type Row = { id: string; title: string; symbol: string | null };

/** Neutrinos jotted as one-liners inside their quark or lepton; each can be opened as a full screen later. */
export function QuickNeutrinos({ parentId, initial }: { parentId: string; initial: Row[] }) {
  const [rows, setRows] = useState(initial);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const changed = () => window.dispatchEvent(new Event(TREE_CHANGED));

  async function add(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter" || !draft.trim() || busy.current) return;
    e.preventDefault();
    busy.current = true;
    const res = await createParticleAction({ title: draft, parentId, kind: "neutrino" });
    busy.current = false;
    if (!res.ok) return setError(res.error);
    setError(null);
    setRows((r) => [...r, { id: res.data.id, title: res.data.title, symbol: null }]);
    setDraft("");
    changed();
  }

  async function rename(row: Row, title: string) {
    if (!title.trim() || title.trim() === row.title) return;
    const res = await renameNodeAction(row.id, title);
    if (!res.ok) return setError(res.error);
    setError(null);
    setRows((r) => r.map((x) => (x.id === row.id ? { ...x, title: title.trim() } : x)));
    changed();
  }

  return (
    <section aria-label="Neutrinos" className="space-y-1">
      <h2 className="font-serif text-lg">Neutrinos</h2>
      <ul className="space-y-0.5">
        {rows.map((row) => (
          <li key={row.id} className="group flex items-center gap-2">
            <ParticleGlyph kind="neutrino" size={12} />
            <input
              aria-label={`Neutrino ${row.title}`}
              defaultValue={row.title}
              onBlur={(e) => rename(row, e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              className="min-w-0 flex-1 rounded bg-transparent px-1 py-0.5 italic outline-none focus:bg-[var(--chip)]"
            />
            <SymbolTex tex={row.symbol} className="text-sm" />
            <Link href={`/node/${row.id}`} aria-label={`Open ${row.title}`} className="text-xs text-[var(--muted)] hover:text-[var(--ink)]">
              Open →
            </Link>
          </li>
        ))}
        <li className="flex items-center gap-2">
          <ParticleGlyph kind="neutrino" size={12} colour="var(--muted)" />
          <input
            aria-label="New neutrino"
            value={draft}
            placeholder="Add a neutrino…"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={add}
            className="min-w-0 flex-1 rounded bg-transparent px-1 py-0.5 outline-none placeholder:text-[var(--muted)] focus:bg-[var(--chip)]"
          />
        </li>
      </ul>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </section>
  );
}
