"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { LinkTarget } from "@/lib/notes";
import { kindOfLevel, kindWord, type ParticleKind } from "@/lib/particles";

/** Where the highlighted words are: which particle's note, and where new particles made from it go. */
export type Here = {
  id: string;
  kind: ParticleKind;
  fieldId: string;
  /** The hadron this particle is in (or is), for "Quark…". */
  hadronId: string | null;
  /** Where a new neutrino goes: this particle, or (in a neutrino's peek) the neutrino's parent. */
  neutrinoParentId: string;
};

/** A hadron to put a new quark in, with the field it is in. */
export type Hadron = { id: string; title: string; field: string };

export type CreateRequest =
  | { kind: "neutrino" | "lepton"; name: string }
  | { kind: "quark"; name: string; hadron: { id: string } | { newTitle: string } };

const label = (t: LinkTarget) => (t.heading ? `${t.nodeTitle} › ${t.heading}` : t.nodeTitle);
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Shown next to highlighted words: choose the particle (or section) they interact with, or create it. */
export function InteractPicker({
  initialQuery,
  here,
  search,
  searchHadrons,
  create,
  onPick,
  onClose,
  style,
}: {
  initialQuery: string;
  here: Here;
  search: (query: string) => Promise<LinkTarget[]>;
  searchHadrons: (query: string) => Promise<Hadron[]>;
  create: (req: CreateRequest) => Promise<LinkTarget | null>;
  onPick: (target: LinkTarget) => void;
  onClose: () => void;
  style?: CSSProperties;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<LinkTarget[] | null>(null);
  const [quark, setQuark] = useState<string | null>(null); // the new quark's name, once "Quark…" is chosen
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      const r = await search(query);
      if (!cancelled) setResults(r);
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, search]);

  async function make(req: CreateRequest) {
    setBusy(true);
    setError(null);
    try {
      const made = await create(req);
      if (made) onPick(made);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn’t create it");
    } finally {
      setBusy(false);
    }
  }

  const name = query.trim();
  const canCreate = !!name && results !== null && !results.some((r) => !r.heading && same(r.nodeTitle, name));

  return (
    <div
      role="dialog"
      aria-label="Interact"
      className="z-50 w-80 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-2 text-sm text-[var(--ink)] shadow-lg"
      style={style}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {quark === null ? (
        <>
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "Enter" && results?.length) {
                e.preventDefault();
                onPick(results[0]);
              }
            }}
            placeholder="Interact with…"
            className="mb-1 w-full rounded border border-[var(--border)] bg-transparent px-2 py-1 outline-none"
          />
          <ul role="listbox" className="max-h-64 overflow-y-auto">
            {results?.map((t) => (
              <li
                key={`${t.nodeId}:${t.blockId}`}
                role="option"
                aria-selected={false}
                aria-label={label(t)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  onPick(t);
                }}
                className="cursor-pointer rounded px-2 py-1 hover:bg-[var(--chip)]"
              >
                <span>{t.heading ? <>{t.nodeTitle} <span className="text-[var(--muted)]">›</span> {t.heading}</> : t.nodeTitle}</span>
                <span className="ml-2 text-xs text-[var(--muted)]">{t.heading ? "section" : kindWord(kindOfLevel(t.level))}</span>
              </li>
            ))}
            {results && !results.length && <li className="px-2 py-1 text-[var(--muted)]">No matching particles</li>}
          </ul>
          {canCreate && (
            <div role="group" aria-label={`Create “${name}”`} className="mt-1 border-t border-[var(--border)] pt-1.5">
              <p className="px-2 pb-1 text-xs text-[var(--muted)]">Create “{name}” as</p>
              <div className="flex gap-1.5 px-2">
                {(["neutrino", "lepton"] as const).map((kind) => (
                  <button key={kind} type="button" aria-label={kind === "neutrino" ? "Neutrino" : "Lepton"} disabled={busy} onClick={() => make({ kind, name })} className="rounded border border-[var(--border)] px-2 py-0.5 hover:bg-[var(--chip)] disabled:opacity-50">
                    {kind === "neutrino" ? "Neutrino" : "Lepton"}
                  </button>
                ))}
                <button type="button" aria-label="Quark…" disabled={busy} onClick={() => setQuark(name)} className="rounded border border-[var(--border)] px-2 py-0.5 hover:bg-[var(--chip)] disabled:opacity-50">
                  Quark…
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <HadronStep name={quark} here={here} searchHadrons={searchHadrons} busy={busy} onBack={() => setQuark(null)} onChoose={(hadron) => make({ kind: "quark", name: quark, hadron })} />
      )}
      {error && (
        <p role="alert" className="px-2 pt-1 text-[var(--bad)]">
          {error}
        </p>
      )}
    </div>
  );
}

/** "Quark…": which hadron the new quark goes in — this particle's own hadron first — or a new hadron by name. */
function HadronStep({
  name,
  here,
  searchHadrons,
  busy,
  onBack,
  onChoose,
}: {
  name: string;
  here: Here;
  searchHadrons: (q: string) => Promise<Hadron[]>;
  busy: boolean;
  onBack: () => void;
  onChoose: (hadron: { id: string } | { newTitle: string }) => void;
}) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<Hadron[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      const r = await searchHadrons(q);
      if (!cancelled) setList([...r].sort((a, b) => Number(b.id === here.hadronId) - Number(a.id === here.hadronId)));
    }, 100);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q, searchHadrons, here.hadronId]);
  const typed = q.trim();
  return (
    <div>
      <p className="px-2 pb-1 text-xs text-[var(--muted)]">
        <button type="button" onClick={onBack} className="mr-1 hover:text-[var(--ink)]">‹</button>
        Quark “{name}” in which hadron?
      </p>
      <input
        type="search"
        autoFocus
        aria-label="Which hadron?"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Find or name a hadron…"
        className="mb-1 w-full rounded border border-[var(--border)] bg-transparent px-2 py-1 outline-none"
      />
      <ul role="listbox" className="max-h-52 overflow-y-auto">
        {list?.map((h) => (
          <li
            key={h.id}
            role="option"
            aria-selected={false}
            aria-label={h.title}
            onMouseDown={(e) => {
              e.preventDefault();
              if (!busy) onChoose({ id: h.id });
            }}
            className="cursor-pointer rounded px-2 py-1 hover:bg-[var(--chip)]"
          >
            {h.title}
            <span className="ml-2 text-xs text-[var(--muted)]">{h.id === here.hadronId ? "this one · " : ""}{h.field && `in ${h.field}`}</span>
          </li>
        ))}
      </ul>
      {/* Always offered, under any hadron of the same name: a second one is made only on purpose. */}
      {typed && list !== null && (
        <button type="button" aria-label={`New hadron “${typed}”`} disabled={busy} onClick={() => onChoose({ newTitle: typed })} className="mt-1 w-full rounded px-2 py-1 text-left hover:bg-[var(--chip)] disabled:opacity-50">
          New hadron “{typed}” <span className="text-xs text-[var(--muted)]">in this field</span>
        </button>
      )}
    </div>
  );
}
