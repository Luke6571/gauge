"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { searchInNotesAction } from "@/app/actions";
import type { Piece } from "@/lib/glimpse";
import { KIND_LABEL, kindsUnder, type ParticleKind } from "@/lib/particles";
import { CreateParticleBox, type CreateParent } from "./CreateParticleBox";
import { findSeen } from "./find";
import { toggleFocus } from "./focus-mode";
import { Glimpse, Pieces } from "./Glimpse";
import { popIn } from "./motion";
import { ParticleGlyph } from "./ParticleGlyph";
import { refreshParticles, seeParticles, useParticles, type Seen } from "./particles-store";
import { useRecent } from "./recent";
import { SearchIcon } from "./SearchField";
import { Keys, OPEN_SHORTCUTS } from "./Shortcuts";
import { TREE_CHANGED } from "./Sidebar";
import { SymbolTex } from "./SymbolTex";
import { switchTheme } from "./ThemeToggle";
import { useTheme } from "./use-theme";

export const OPEN_PALETTE = "gauge:open-palette";

type Row = { key: string; label: string; group: string; of?: Seen; line?: Piece[]; keys?: string[]; run: () => void };
type Found = { q: string; hits: { nodeId: string; line: Piece[] }[] };

const where = (s: Seen) => s.path.map((p) => p.title).join(" › ");

/** Other words people type for a command. */
const ALSO: Record<string, string> = { home: "home start fields", theme: "theme dark light night day", focus: "focus sidebar", keys: "keyboard shortcuts help" };

/** ⌘K: what was read last; then names, words inside notes and commands, with a preview of the chosen one. Also makes a new particle and asks where it goes. */
export function CommandPalette() {
  const router = useRouter();
  const theme = useTheme();
  const nodes = useParticles();
  const recent = useRecent();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"find" | "where">("find");
  const [query, setQuery] = useState("");
  const [here, setHere] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [active, setActive] = useState(0);
  const [found, setFound] = useState<Found>({ q: "", hits: [] });
  const [creating, setCreating] = useState<{ parent: CreateParent | null; kinds: ParticleKind[]; title: string } | null>(null);
  const restore = useRef<HTMLElement | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);

  function show() {
    restore.current = document.activeElement as HTMLElement | null;
    setStep("find");
    setQuery("");
    setActive(0);
    setHere(/^\/node\/([^/]+)/.exec(window.location.pathname)?.[1] ?? null);
    setOpen(true);
    void refreshParticles();
  }

  function close() {
    setOpen(false);
    setCreating(null);
  }

  // Closed: back to whatever had the focus.
  useEffect(() => {
    if (!open) restore.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        e.stopPropagation();
        if (document.getElementById("palette-list")) close();
        else show();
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

  // Words inside notes are asked for once the typing pauses.
  const asked = step === "find" && open ? query.trim() : "";
  useEffect(() => {
    if (asked.length < 3) return;
    let here = true;
    const t = setTimeout(() => void searchInNotesAction(asked).then((r) => here && setFound({ q: asked, hits: r.ok ? r.data : [] })), 180);
    return () => {
      here = false;
      clearTimeout(t);
    };
  }, [asked]);

  const seen = useMemo(() => (open ? seeParticles(nodes, theme) : []), [open, nodes, theme]);

  const rows: Row[] = useMemo(() => {
    const q = query.trim();
    const byId = new Map(seen.map((s) => [s.id, s]));
    const go = (s: Seen, group: string, line?: Piece[]): Row => ({ key: `${line ? "in-" : ""}${s.id}`, label: s.title, group, of: s, line, run: () => (close(), router.push(`/node/${s.id}`)) });
    if (step === "where") {
      const into = (q ? findSeen(seen, q, recent, 20) : seen).filter((s) => kindsUnder(s.kind).length > 0).slice(0, 8);
      return [
        { key: "none", label: "Nowhere — a new field", group: "", run: () => setCreating({ parent: null, kinds: ["field"], title: name }) },
        ...into.map((s) => ({ ...go(s, ""), run: () => setCreating({ parent: { id: s.id, title: s.title, kind: s.kind }, kinds: kindsUnder(s.kind), title: name }) })),
      ];
    }
    const to = (key: string, label: string, run: () => void, keys?: string[]): Row => ({ key, label, group: "Do", keys, run: () => (close(), run()) });
    const commands = [
      to("home", "Go to your universe", () => router.push("/")),
      to("map", "Go to the map", () => router.push("/map")),
      to("review", "Go to Review", () => router.push("/review")),
      to("settings", "Open Settings", () => router.push("/settings")),
      to("theme", theme === "dark" ? "Switch to daylight" : "Switch to night", () => switchTheme(document.body)),
      to("focus", "Show or hide the sidebar", toggleFocus, ["⌘", "\\"]),
      to("keys", "Shortcuts", () => window.dispatchEvent(new Event(OPEN_SHORTCUTS)), ["?"]),
    ];
    if (!q) {
      const last = recent.filter((id) => id !== here).flatMap((id) => byId.get(id) ?? []).slice(0, 6);
      return [...(last.length ? last.map((s) => go(s, "Read last")) : seen.filter((s) => s.kind === "field").slice(0, 6).map((s) => go(s, "Fields"))), ...commands];
    }
    const names = findSeen(seen, q, recent);
    const inside = found.q && q.startsWith(found.q.slice(0, 3)) ? found.hits.flatMap((h) => (names.some((n) => n.id === h.nodeId) || !byId.has(h.nodeId) ? [] : [go(byId.get(h.nodeId)!, "In your notes", h.line)])) : [];
    const low = q.toLowerCase();
    return [
      ...names.map((s) => go(s, "Particles")),
      ...inside,
      ...commands.filter((c) => `${c.label} ${ALSO[c.key] ?? ""}`.toLowerCase().includes(low)),
      {
        key: "new",
        label: `New particle “${q}”…`,
        group: "Make",
        run: () => {
          setName(q);
          setQuery("");
          setActive(0);
          setStep("where");
        },
      },
    ];
    // close/router are stable enough for a list rebuilt on every keystroke
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen, query, step, name, recent, found, theme, here]);

  const current = Math.min(active, Math.max(0, rows.length - 1));
  useEffect(() => {
    list.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest" });
  }, [current, rows]);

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

  /** With ⌘ held, a note opens in a tab of its own. */
  const choose = (r: Row | undefined, e: { metaKey: boolean; ctrlKey: boolean }) => {
    if (r?.of && step === "find" && (e.metaKey || e.ctrlKey)) window.open(`/node/${r.of.id}`, "_blank");
    else r?.run();
  };
  const chosen = rows[current]?.of;
  const words = query.trim().toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  return (
    <div ref={popIn} data-motion="fade" className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 px-3 pt-[12vh]" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div
        ref={popIn}
        data-motion="unroll"
        role="dialog"
        aria-modal="true"
        aria-label="Search and create"
        className="gauge-pop gauge-palette"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            if (step === "where") {
              setStep("find");
              setQuery(name);
              setActive(0);
            } else close();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((current + 1) % Math.max(1, rows.length));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((current - 1 + rows.length) % Math.max(1, rows.length));
          } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            choose(rows[current], e);
          }
        }}
      >
        {step === "where" && <p className="px-5 pt-4 text-sm text-[var(--muted)]">Where does “{name}” go?</p>}
        <div className="relative border-b border-[var(--border)]">
          <SearchIcon className="gauge-slide-aside absolute left-5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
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
            placeholder={step === "find" ? "Find anything you have written" : "Search for a particle to put it in"}
            className="w-full bg-transparent py-4 pl-13 pr-5 text-lg outline-none placeholder:text-[var(--muted)]"
          />
        </div>
        <div className="gauge-palette-body">
          <ul ref={list} id="palette-list" role="listbox" className="min-h-0 overflow-y-auto p-2">
            {rows.map((r, i) => (
              <li key={r.key} role="presentation">
                {r.group && r.group !== rows[i - 1]?.group && <p className="px-3 pb-1 pt-2.5 text-[13px] text-[var(--muted)]">{r.group}</p>}
                <div
                  id={`palette-${r.key}`}
                  role="option"
                  aria-selected={i === current}
                  onMouseMove={() => i !== current && setActive(i)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => choose(r, e)}
                  className="gauge-choice"
                  style={r.of && ({ "--row": r.of.colour } as React.CSSProperties)}
                >
                  {r.of ? <ParticleGlyph kind={r.of.kind} size={15} colour={r.of.colour} /> : <span aria-hidden="true" className="w-[15px] text-center text-[var(--muted)]">{r.key === "new" ? "+" : "›"}</span>}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{r.of && !r.line ? <Pieces of={[{ s: r.label }]} mark={words} /> : r.label}</span>
                    {r.of && (r.line || r.of.path.length > 0) && (
                      <span className="block truncate text-[13px] text-[var(--muted)]">{r.line ? <Pieces of={r.line} mark={words} /> : where(r.of)}</span>
                    )}
                  </span>
                  {r.keys && <Keys keys={r.keys} />}
                </div>
              </li>
            ))}
          </ul>
          {chosen && step === "find" && (
            <aside className="gauge-palette-look" aria-hidden="true">
              <p className="text-[13px] text-[var(--muted)]">{chosen.path.length ? where(chosen) : KIND_LABEL[chosen.kind]}</p>
              <div className="mt-1 flex items-baseline justify-between gap-3">
                <h3 className="font-serif text-2xl leading-tight" style={{ color: chosen.colour }}>{chosen.title}</h3>
                <SymbolTex tex={chosen.symbol} className="shrink-0 text-lg text-[var(--muted)]" />
              </div>
              {chosen.kind === "field" ? <Holds of={chosen} seen={seen} /> : <Glimpse id={chosen.id} className="mt-3 font-serif text-base leading-relaxed" />}
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}

/** What a field holds, by name. */
function Holds({ of, seen }: { of: Seen; seen: Seen[] }) {
  const inside = seen.filter((s) => s.path.at(-1)?.id === of.id);
  return (
    <ul className="mt-3 space-y-1.5 text-[15px]">
      {inside.slice(0, 9).map((s) => (
        <li key={s.id} className="flex items-center gap-2">
          <ParticleGlyph kind={s.kind} size={13} colour={s.colour} />
          <span className="truncate">{s.title}</span>
        </li>
      ))}
      {inside.length > 9 && <li className="text-[var(--muted)]">and {inside.length - 9} more</li>}
    </ul>
  );
}

/** Header button that opens the palette. */
export function PaletteButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN_PALETTE))}
      className="gauge-find"
    >
      <SearchIcon />
      <span className="max-md:sr-only">Find anything</span>
      <kbd className="gauge-key max-md:hidden">⌘K</kbd>
    </button>
  );
}
