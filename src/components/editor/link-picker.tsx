"use client";

import { popIn } from "../motion";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import type { LinkTarget } from "@/lib/notes";
import { ParticleGlyph } from "../ParticleGlyph";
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

/** A list chosen from while typing: ↑ and ↓ move, Enter takes the lit one, which is the first until moved. */
function useChoice<T>(list: T[] | null, choose: (item: T) => void) {
  const id = useId();
  const box = useRef<HTMLUListElement>(null);
  const [moved, setMoved] = useState<{ list: T[] | null; at: number }>({ list: null, at: 0 });
  const at = moved.list === list ? moved.at : 0;
  const count = list?.length ?? 0;
  const onKeyDown = (e: KeyboardEvent) => {
    if (!list || !count || e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = (at + (e.key === "ArrowDown" ? 1 : -1) + count) % count;
      setMoved({ list, at: next });
      box.current?.children[next]?.scrollIntoView?.({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(list[at]);
    }
  };
  return {
    onKeyDown,
    input: { "aria-controls": id, "aria-activedescendant": count ? `${id}-${at}` : undefined },
    list: { ref: box, id, role: "listbox" as const },
    option: (i: number) => ({
      id: `${id}-${i}`,
      role: "option" as const,
      "aria-selected": i === at,
      onMouseMove: () => i !== at && setMoved({ list, at: i }),
      onMouseDown: (e: { preventDefault(): void }) => {
        e.preventDefault();
        choose(list![i]);
      },
      className: "gauge-item cursor-pointer aria-selected:bg-[color-mix(in_srgb,var(--ink)_8%,transparent)] hover:bg-transparent",
    }),
  };
}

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

  const pick = useChoice(results, onPick);
  const name = query.trim();
  const canCreate = !!name && results !== null && !results.some((r) => !r.heading && same(r.nodeTitle, name));

  return (
    <div
      ref={popIn}
      role="dialog"
      aria-label="Interact"
      className="gauge-pop z-50 w-80 p-2 text-sm"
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
              else pick.onKeyDown(e);
            }}
            {...pick.input}
            placeholder="Interact with…"
            className="mb-1 w-full gauge-box outline-none"
          />
          <ul {...pick.list} className="max-h-64 overflow-y-auto">
            {results?.map((t, i) => (
              <li
                key={`${t.nodeId}:${t.blockId}`}
                aria-label={label(t)}
                {...pick.option(i)}
              >
                <ParticleGlyph kind={kindOfLevel(t.level)} />
                <span className="min-w-0 flex-1">{t.heading ? <>{t.nodeTitle} <span className="text-[var(--muted)]">›</span> {t.heading}</> : t.nodeTitle}</span>
                <span className="shrink-0 text-[13px] text-[var(--muted)]">{t.heading ? "section" : kindWord(kindOfLevel(t.level))}</span>
              </li>
            ))}
            {results && !results.length && <li className="px-2 py-1 text-[var(--muted)]">No matching particles</li>}
          </ul>
          {canCreate && (
            <div role="group" aria-label={`Create “${name}”`} className="mt-1 border-t border-[var(--border)] pt-1.5">
              <p className="px-2 pb-1 text-xs text-[var(--muted)]">Create “{name}” as</p>
              <div className="flex gap-1.5 px-2">
                {(["neutrino", "lepton"] as const).map((kind) => (
                  <button key={kind} type="button" aria-label={kind === "neutrino" ? "Neutrino" : "Lepton"} disabled={busy} onClick={() => make({ kind, name })} className="gauge-pill disabled:opacity-50">
                    {kind === "neutrino" ? "Neutrino" : "Lepton"}
                  </button>
                ))}
                <button type="button" aria-label="Quark…" disabled={busy} onClick={() => setQuark(name)} className="gauge-pill disabled:opacity-50">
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
  const pick = useChoice(list, (h) => !busy && onChoose({ id: h.id }));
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
        onKeyDown={(e) => {
          if (e.key === "Escape") onBack();
          else pick.onKeyDown(e);
        }}
        {...pick.input}
        placeholder="Find or name a hadron…"
        className="mb-1 w-full gauge-box outline-none"
      />
      <ul {...pick.list} className="max-h-52 overflow-y-auto">
        {list?.map((h, i) => (
          <li
            key={h.id}
            aria-label={h.title}
            {...pick.option(i)}
          >
            <span className="min-w-0 flex-1">{h.title}</span>
            <span className="shrink-0 text-[13px] text-[var(--muted)]">{h.id === here.hadronId ? "this one · " : ""}{h.field && `in ${h.field}`}</span>
          </li>
        ))}
      </ul>
      {/* Always offered, under any hadron of the same name: a second one is made only on purpose. */}
      {typed && list !== null && (
        <button type="button" aria-label={`New hadron “${typed}”`} disabled={busy} onClick={() => onChoose({ newTitle: typed })} className="gauge-item mt-1 disabled:opacity-50">
          New hadron “{typed}” <span className="text-xs text-[var(--muted)]">in this field</span>
        </button>
      )}
    </div>
  );
}
