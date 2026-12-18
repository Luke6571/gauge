"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { listAllNodesAction } from "@/app/actions";
import { KIND_LABEL, kindOf, kindsUnder, type ParticleKind } from "@/lib/particles";
import type { GraphNode } from "@/lib/types";
import { CreateParticleBox, type CreateParent } from "./CreateParticleBox";
import { popIn } from "./motion";
import { ParticleGlyph } from "./ParticleGlyph";
import { SearchIcon } from "./SearchField";
import { TREE_CHANGED } from "./Sidebar";

export const OPEN_PALETTE = "gauge:open-palette";

type Item = { id: string; title: string; kind: ParticleKind };
type Row = { key: string; label: string; kind?: ParticleKind; run: () => void };

/** ⌘K: find any particle, or make a new one and say where it goes. */
export function CommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"find" | "where">("find");
  const [query, setQuery] = useState("");
  const [name, setName] = useState("");
  const [active, setActive] = useState(0);
  const [items, setItems] = useState<Item[]>([]);
  const [creating, setCreating] = useState<{ parent: CreateParent | null; kinds: ParticleKind[]; title: string } | null>(null);
  const restore = useRef<HTMLElement | null>(null);
  const input = useRef<HTMLInputElement>(null);

  function show() {
    restore.current = document.activeElement as HTMLElement | null;
    setStep("find");
    setQuery("");
    setActive(0);
    setOpen(true);
    void listAllNodesAction().then((res) => {
      if (!res.ok) return;
      const byId = new Map(res.data.map((n: GraphNode) => [n.id, n]));
      setItems(
        res.data.map((n: GraphNode) => ({
          id: n.id,
          title: n.title,
          kind: kindOf(n.level, n.parent_id ? (byId.get(n.parent_id)?.level ?? null) : null),
        })),
      );
    });
  }

  function close() {
    setOpen(false);
    setCreating(null);
    restore.current?.focus();
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        e.stopPropagation();
        show();
      }
    };
    const onOpen = () => show();
    window.addEventListener("keydown", onKey, { capture: true });
    window.addEventListener(OPEN_PALETTE, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey, { capture: true });
      window.removeEventListener(OPEN_PALETTE, onOpen);
    };
  }, []);

  useEffect(() => {
    if (open && !creating) input.current?.focus();
  }, [open, creating, step]);

  const rows: Row[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (i: Item) => !q || i.title.toLowerCase().includes(q);
    if (step === "find") {
      const found: Row[] = items
        .filter(match)
        .slice(0, 8)
        .map((i) => ({ key: i.id, label: i.title, kind: i.kind, run: () => (close(), router.push(`/node/${i.id}`)) }));
      if (q) {
        found.push({
          key: "new",
          label: `New particle “${query.trim()}”…`,
          run: () => {
            setName(query.trim());
            setQuery("");
            setActive(0);
            setStep("where");
          },
        });
      }
      return found;
    }
    const top: Row = { key: "none", label: "Nowhere — a new field", kind: "field", run: () => setCreating({ parent: null, kinds: ["field"], title: name }) };
    const parents: Row[] = items
      .filter((i) => kindsUnder(i.kind).length > 0 && match(i))
      .slice(0, 8)
      .map((i) => ({
        key: i.id,
        label: i.title,
        kind: i.kind,
        run: () => setCreating({ parent: { id: i.id, title: i.title, kind: i.kind }, kinds: kindsUnder(i.kind), title: name }),
      }));
    return [top, ...parents];
    // close/router are stable enough for a list rebuilt on every keystroke
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, query, step, name]);

  if (!open) return null;

  if (creating) {
    return (
      <CreateParticleBox
        parent={creating.parent}
        kinds={creating.kinds}
        initialTitle={creating.title}
        fieldOptions={!creating.parent}
        onDone={(node) => {
          close();
          if (!node) return;
          window.dispatchEvent(new Event(TREE_CHANGED));
          router.push(`/node/${node.id}`);
        }}
      />
    );
  }

  const current = Math.min(active, Math.max(0, rows.length - 1));
  return (
    <div ref={popIn} data-motion="fade" className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 pt-[14vh]" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div
        ref={popIn}
        data-motion="unroll"
        role="dialog"
        aria-modal="true"
        aria-label="Search and create"
        className="gauge-pop w-[min(34rem,94vw)] overflow-hidden"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            close();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, rows.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            rows[current]?.run();
          }
        }}
      >
        {step === "where" && (
          <p className="border-b border-[var(--border)] px-4 pt-3 pb-2 text-xs text-[var(--muted)]">
            Where does “{name}” go?
          </p>
        )}
        <div className="relative">
        <SearchIcon className="gauge-slide-aside absolute left-4 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
        <input
          ref={input}
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-activedescendant={rows[current] ? `palette-${rows[current].key}` : undefined}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          placeholder={step === "find" ? "Find a particle, or type a new name" : "Search for a particle to put it in"}
          className="w-full border-b border-[var(--border)] bg-transparent py-3 pl-11 pr-4 text-[15px] outline-none"
        />
        </div>
        <ul id="palette-list" role="listbox" className="max-h-80 overflow-y-auto py-1">
          {rows.map((r, i) => (
            <li
              key={r.key}
              id={`palette-${r.key}`}
              role="option"
              aria-selected={i === current}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => e.preventDefault()}
              onClick={r.run}
              className={`flex cursor-pointer items-center gap-2.5 px-4 py-2 text-sm ${i === current ? "bg-[var(--chip)]" : ""}`}
            >
              {r.kind ? <ParticleGlyph kind={r.kind} size={13} /> : <span className="w-[13px] text-center text-[var(--muted)]">+</span>}
              <span className="flex-1 truncate">{r.label}</span>
              {r.kind && r.key !== "none" && <span className="font-mono text-xs text-[var(--muted)]">{KIND_LABEL[r.kind]}</span>}
            </li>
          ))}
          {!rows.length && <li className="px-4 py-3 text-sm text-[var(--muted)]">No matching particles</li>}
        </ul>
      </div>
    </div>
  );
}

/** Header button that opens the palette. */
export function PaletteButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE))}
      className="flex min-h-11 items-center gap-2 px-1 text-[var(--muted)] hover:text-[var(--ink)]"
    >
      <span className="max-md:sr-only">Find anything</span><SearchIcon className="md:hidden" /> <kbd className="font-mono text-xs max-md:hidden">⌘K</kbd>
    </button>
  );
}
