"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { addInteractionAction, savePositionsAction } from "@/app/actions";
import { depthForRatio, type Depth, type MapLink, type MapNode } from "@/lib/map/collapse";
import { hadronRadii, layoutGraph, mergePositions } from "@/lib/map/layout";
import { buildScene, interactionKind, neighboursOf, particleOf, type InteractionKind, type Particle } from "@/lib/map/physics";
import { INTERACTION_LABEL, KIND_LABEL, kindsUnder } from "@/lib/particles";
import { placeAt, type Placement } from "@/lib/map/place";
import { CreateParticleBox } from "../CreateParticleBox";
import { TREE_CHANGED } from "../Sidebar";
import { ancestorsOf, descendantCounts, dragGroup, searchNodes } from "@/lib/map/view";
import { byOrder } from "@/lib/order";
import { colourForField, fieldColour as colourOfField } from "@/lib/theme";
import { useTheme } from "../use-theme";
import { FieldCanvas, type FieldCanvasHandle } from "./FieldCanvas";
import { LineSample } from "./LineSample";
import { SymbolTex } from "../SymbolTex";

type Props = { nodes: MapNode[]; links: MapLink[]; types: { name: string; colour: string }[] };

const SCALES: { label: string; ratio: number }[] = [
  { label: "Fields", ratio: 1 },
  { label: "Hadrons", ratio: 0.45 },
  { label: "Particles", ratio: 0.2 },
  { label: "Neutrinos", ratio: 0.08 },
];
const KINDS: { kind: InteractionKind; label: string }[] = [
  { kind: "strong", label: "Strong" },
  { kind: "em", label: "Electromagnetic" },
  { kind: "weak", label: "Weak" },
  { kind: "higgs", label: "Higgs" },
];
const KIND_OF: Record<Particle, string> = {
  field: "Field",
  hadron: "Hadron",
  quark: "Quark",
  lepton: "Lepton",
  neutrino: "Neutrino",
};
const panel = "rounded-[10px] border border-[var(--border)] bg-[var(--panel)] p-3.5 text-[var(--ink)] backdrop-blur-md";
const heading = "mb-2 font-mono text-[11px] font-semibold uppercase tracking-[.12em] text-[var(--muted)]";


export function MapView({ nodes, links }: Props) {
  const router = useRouter();
  const theme = useTheme();
  const canvas = useRef<FieldCanvasHandle>(null);
  const card = useRef<HTMLDivElement>(null);
  const ratio = useRef(1);
  const pinned = useRef(new Set(nodes.filter((n) => n.pinned).map((n) => n.id)));

  const [positions, setPositions] = useState(() => layoutGraph(nodes));
  // New particles (made here, then the map refreshes) join where they were made; nothing already shown moves.
  const [laidOut, setLaidOut] = useState(nodes);
  if (laidOut !== nodes) {
    setLaidOut(nodes);
    setPositions(mergePositions(positions, nodes));
  }
  // The latest positions, for saving at the end of a drag (state may not have re-rendered yet).
  const positionsRef = useRef(positions);
  useLayoutEffect(() => {
    positionsRef.current = positions;
    for (const n of nodes) if (n.pinned) pinned.current.add(n.id);
  }, [positions, nodes]);
  const [depth, setDepth] = useState<Depth>(0);
  // `/map?focus=<id>` (from a particle's "Show on map") opens with that particle selected and in view.
  const focusParam = useSearchParams().get("focus");
  const focusId = focusParam && nodes.some((n) => n.id === focusParam) ? focusParam : null;
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(focusId ? ancestorsOf(nodes, focusId) : []));
  const fields = useMemo(() => nodes.filter((n) => n.level === "field").sort((a, b) => byOrder(a, b) || a.id.localeCompare(b.id)), [nodes]);
  // Fields the user has unticked; a field hidden from the map starts unticked (tick it to look). New fields show.
  const [offFields, setOffFields] = useState<Set<string>>(() => new Set(fields.filter((f) => f.hidden).map((f) => f.id)));
  const shownFields = useMemo(() => new Set(fields.filter((f) => !offFields.has(f.id)).map((f) => f.id)), [fields, offFields]);
  const [shownKinds, setShownKinds] = useState<Set<InteractionKind>>(() => new Set(KINDS.map((k) => k.kind)));
  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(focusId);
  const [query, setQuery] = useState("");

  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const counts = useMemo(() => descendantCounts(nodes), [nodes]);
  const radii = useMemo(() => hadronRadii(nodes, positions), [nodes, positions]);
  const bounds = useMemo(() => [...positions.values()], [positions]);
  const scene = useMemo(
    () => buildScene({ nodes, links, positions, radii, depth, expanded, fields: shownFields, kinds: shownKinds }),
    [nodes, links, positions, radii, depth, expanded, shownFields, shownKinds],
  );
  const neighbours = useMemo(() => neighboursOf(scene, hovered ?? selected), [scene, hovered, selected]);
  // A selected page hidden at this scale (e.g. a quark seen from Fields) highlights nothing.
  const focus = neighbours ? (hovered ?? selected) : null;

  const toggle = <T,>(set: (f: (s: Set<T>) => Set<T>) => void, v: T) =>
    set((prev) => {
      const s = new Set(prev);
      if (s.has(v)) s.delete(v);
      else s.add(v);
      return s;
    });

  const onDrag = (id: string, dx: number, dy: number, done: boolean) => {
    const group = dragGroup(nodes, id);
    if (!done) {
      const prev = positionsRef.current;
      const next = new Map(prev);
      for (const g of group) {
        const p = prev.get(g);
        if (p) next.set(g, { x: p.x + dx, y: p.y + dy });
      }
      positionsRef.current = next;
      setPositions(next);
      return;
    }
    // Only dragged (pinned) pages are saved; the rest are laid out fresh on each visit.
    pinned.current.add(id);
    const now = positionsRef.current;
    const rows = group
      .filter((g) => pinned.current.has(g) && now.has(g))
      .map((g) => ({ id: g, x: now.get(g)!.x, y: now.get(g)!.y, pinned: true }));
    void savePositionsAction(rows).then((res) => {
      if (!res.ok) window.alert("Couldn’t save where you moved that. It will go back next time you open the map.");
    });
  };

  useEffect(() => {
    if (!focusId) return;
    const p = positionsRef.current.get(focusId);
    const isField = nodes.find((n) => n.id === focusId)?.level === "field";
    if (p) canvas.current?.animateTo(p.x, p.y, isField ? SCALES[1].ratio : SCALES[2].ratio);
    // Only on arrival with a focus; later moves are the user's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId]);

  const [interactMode, setInteractMode] = useState(false);
  const [creating, setCreating] = useState<(Placement & { at: { x: number; y: number } }) | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const say = (text: string) => {
    setNotice(text);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 3000);
  };

  const interact = async (sourceId: string, targetId: string) => {
    const a = scene.nodes.find((n) => n.id === sourceId) ?? scene.regions.find((n) => n.id === sourceId);
    const b = scene.nodes.find((n) => n.id === targetId) ?? scene.regions.find((n) => n.id === targetId);
    const res = await addInteractionAction(sourceId, targetId);
    if (!res.ok) return say(res.error);
    say(a && b ? `${INTERACTION_LABEL[interactionKind(a, b)]} interaction added` : "Interaction added");
    router.refresh();
  };

  const latestScene = useRef(scene);
  useLayoutEffect(() => {
    latestScene.current = scene;
  });

  // Lets end-to-end tests find particles on the canvas (never in production builds).
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    const w = window as unknown as { __gaugeMap?: unknown };
    w.__gaugeMap = {
      screenOf: (id: string) => canvas.current?.screenOf(id) ?? null,
      placeAt: (sx: number, sy: number) => {
        const p = canvas.current?.worldAt(sx, sy);
        return p ? placeAt(latestScene.current, p.x, p.y) : null;
      },
    };
    return () => {
      delete w.__gaugeMap;
    };
  }, []);

  const focusOn = (id: string) => {
    setExpanded((prev) => new Set([...prev, ...ancestorsOf(nodes, id)]));
    setSelected(id);
    setQuery("");
    const p = positions.get(id);
    if (p) canvas.current?.animateTo(p.x, p.y, Math.min(ratio.current, SCALES[2].ratio));
  };

  /** Scale buttons glide towards the selected page, else the nearest field (or hadron, when zooming past Hadrons). */
  const zoomToScale = (target: number) => {
    const c = canvas.current;
    if (!c) return;
    const at = selected ? positions.get(selected) : undefined;
    if (at) return c.animateTo(at.x, at.y, target);
    const level = target < SCALES[1].ratio ? "topic" : "field";
    const { x, y } = c.centre();
    let best: { x: number; y: number } | undefined;
    let bestD = Infinity;
    for (const n of nodes) {
      const p = positions.get(n.id);
      if (n.level !== level || !p) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) [best, bestD] = [p, d];
    }
    if (best) c.animateTo(best.x, best.y, target);
    else c.zoomTo(target);
  };

  const results = searchNodes(nodes, query);
  const sel = selected ? byId.get(selected) : undefined;
  const selChildren = sel ? nodes.filter((n) => n.parent_id === sel.id) : [];
  const selLinks = sel
    ? links
        .filter((l) => l.source === sel.id || l.target === sel.id)
        .slice(0, 6)
        .map((l) => ({ type: l.type.replaceAll("_", " "), out: l.source === sel.id, other: byId.get(l.source === sel.id ? l.target : l.source)?.title ?? "" }))
    : [];
  const hov = hovered ? byId.get(hovered) : undefined;
  const pathOf = (n: MapNode) => {
    const chain = [...ancestorsOf(nodes, n.id)].reverse().map((a) => byId.get(a)?.title);
    return chain.length ? `in ${chain.join(" › ")}` : "a field";
  };
  const fieldColour = (n: MapNode) => {
    const top = [n.id, ...ancestorsOf(nodes, n.id)].at(-1)!;
    const at = Math.max(0, fields.findIndex((f) => f.id === top));
    return colourOfField(fields[at]?.colour, at, theme);
  };
  const present = (xs: string[]) => [...new Set(xs)].sort().join(",");

  if (!nodes.length) {
    return <p className="p-12 text-[var(--muted)]">Your map is empty. Add a field (a broad subject like “Physics”) to start your map.</p>;
  }

  return (
    <div
      className="relative h-[calc(100vh-56px)] overflow-hidden bg-[var(--bg)]"
      onPointerMove={(e) => {
        const el = card.current;
        if (!el) return;
        const r = e.currentTarget.getBoundingClientRect();
        const x = e.clientX - r.left;
        el.style.left = `${x > r.width - 300 ? x - 270 : x + 24}px`;
        el.style.top = `${Math.max(12, e.clientY - r.top - 30)}px`;
      }}
    >
      <div
        data-testid="map"
        data-depth={depth}
        data-visible={scene.visibleCount}
        data-edges={scene.interactions.length}
        data-particles={present([...scene.nodes.map((n) => n.particle), ...scene.regions.map(() => "field")])}
        data-interactions={present(scene.interactions.map((i) => i.kind))}
        className="absolute inset-0"
      >
        <FieldCanvas
          ref={canvas}
          scene={scene}
          bounds={bounds}
          theme={theme}
          focus={focus}
          neighbours={neighbours}
          onCamera={(r) => {
            ratio.current = r;
            setDepth(depthForRatio(r));
          }}
          onHover={setHovered}
          onSelect={setSelected}
          onOpen={(id) => router.push(`/node/${id}`)}
          onDrag={onDrag}
          interactMode={interactMode}
          onInteract={interact}
          onCreateAt={(x, y) => setCreating({ ...placeAt(scene, x, y), at: { x, y } })}
        />
      </div>

      <div className="absolute left-5 top-5 w-60 space-y-3">
        <div className="relative">
          <input
            type="search"
            aria-label="Search the map"
            placeholder="Find a particle"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && results[0] && focusOn(results[0].id)}
            className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--panel)] px-3 text-sm text-[var(--ink)] outline-none backdrop-blur-md placeholder:text-[var(--muted)] focus:border-[var(--accent)]"
          />
          {query && (
            <ul role="listbox" className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm shadow-lg">
              {results.map((r) => (
                <li key={r.id} role="option" aria-selected={false} className="cursor-pointer px-3 py-2 hover:bg-[var(--chip)]" onMouseDown={() => focusOn(r.id)}>
                  {r.title} <span className="font-mono text-[11px] text-[var(--muted)]">{KIND_OF[particleOf(r, byId)]}</span>
                </li>
              ))}
              {!results.length && <li className="px-3 py-2 text-[var(--muted)]">No matches</li>}
            </ul>
          )}
        </div>
        <fieldset className={panel}>
          <legend className="sr-only">Fields</legend>
          <p className={heading} aria-hidden="true">Fields</p>
          {fields.map((f, i) => (
            <label key={f.id} className="relative flex h-9 cursor-pointer items-center gap-2.5 rounded-md px-2 text-[13.5px] hover:bg-[var(--chip)]">
              <input type="checkbox" className="absolute inset-0 cursor-pointer opacity-0" checked={shownFields.has(f.id)} onChange={() => toggle(setOffFields, f.id)} />
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{
                  background: shownFields.has(f.id) ? colourOfField(f.colour, i, theme) : "transparent",
                  border: `1.5px solid ${colourOfField(f.colour, i, theme)}`,
                  boxShadow: shownFields.has(f.id) ? `0 0 10px ${colourOfField(f.colour, i, theme)}` : undefined,
                }}
              />
              <span className={`flex-1 truncate ${shownFields.has(f.id) ? "" : "text-[var(--muted)] line-through"}`}>{f.title}</span>
              <span className="font-mono text-[11px] text-[var(--muted)]">{(counts.get(f.id) ?? 0) + 1}</span>
            </label>
          ))}
        </fieldset>
      </div>

      <div className={`absolute bottom-5 left-5 w-60 ${panel}`}>
        <fieldset>
          <legend className={heading}>Interactions</legend>
          {KINDS.map(({ kind, label }) => (
            <label key={kind} className={`relative flex h-7 cursor-pointer items-center gap-3 text-[13px] ${shownKinds.has(kind) ? "" : "opacity-40"}`}>
              <input type="checkbox" className="absolute inset-0 cursor-pointer opacity-0" checked={shownKinds.has(kind)} onChange={() => toggle(setShownKinds, kind)} />
              <LineSample kind={kind} colour={kind === "strong" ? colourForField(0, theme) : "var(--ink)"} />
              {label}
            </label>
          ))}
        </fieldset>
        <p className={`${heading} mt-3`}>Particles</p>
        <ul className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[12.5px]">
          {(["hadron", "quark", "lepton", "neutrino"] as const).map((p) => (
            <li key={p} className="flex h-6 items-center gap-2">
              <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="var(--accent)" strokeWidth="1.2">
                {p === "hadron" && <circle cx="10" cy="10" r="8" fill="var(--accent)" fillOpacity=".15" />}
                {p === "hadron" && <circle cx="7" cy="9" r="1.6" fill="var(--accent)" stroke="none" />}
                {p === "hadron" && <circle cx="12.5" cy="12" r="1.6" fill="var(--accent)" stroke="none" />}
                {p === "quark" && <circle cx="10" cy="10" r="3.6" fill="var(--accent)" stroke="none" />}
                {p === "lepton" && <circle cx="10" cy="10" r="7" />}
                {p === "lepton" && <circle cx="10" cy="10" r="3.6" fill="var(--accent)" stroke="none" />}
                {p === "neutrino" && <circle cx="10" cy="10" r="2.6" />}
              </svg>
              {p[0].toUpperCase() + p.slice(1)}
            </li>
          ))}
        </ul>
      </div>

      <nav aria-label="Zoom level" className={`absolute bottom-5 right-5 w-40 ${panel}`}>
        <p className={heading.replace("mb-2", "mb-0.5")}>Scale</p>
        <p className="mb-2.5 font-serif text-[13px] italic text-[var(--muted)]">zoom in, finer structure resolves</p>
        {SCALES.map((s, i) => (
          <button
            key={s.label}
            type="button"
            aria-pressed={depth === i}
            onClick={() => zoomToScale(s.ratio)}
            className={`mb-1 flex h-10 w-full items-center gap-2.5 rounded-md border px-2.5 text-[13.5px] transition active:translate-y-px ${
              depth === i ? "border-[var(--border)] bg-[var(--chip)]" : "border-transparent hover:bg-[var(--chip)]"
            }`}
          >
            <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
              <circle cx="9" cy="9" r={[6.5, 5, 3.5, 1.8][i]} fill={depth === i ? "var(--ink)" : "none"} stroke="var(--ink)" strokeWidth="1.4" />
            </svg>
            {s.label}
          </button>
        ))}
        <div className="mt-1.5 flex gap-1.5">
          <button type="button" aria-label="Zoom out" onClick={() => canvas.current?.zoomTo(ratio.current * 1.8)} className="h-9 flex-1 rounded-md border border-[var(--border)] bg-[var(--chip)] text-lg active:translate-y-px">−</button>
          <button type="button" aria-label="Zoom in" onClick={() => canvas.current?.zoomTo(ratio.current / 1.8)} className="h-9 flex-1 rounded-md border border-[var(--border)] bg-[var(--chip)] text-lg active:translate-y-px">+</button>
        </div>
        <button
          type="button"
          className="mt-2 w-full text-left text-xs text-[var(--muted)] hover:text-[var(--ink)]"
          onClick={() => {
            setExpanded(new Set());
            setSelected(null);
            canvas.current?.reset();
          }}
        >
          Reset view
        </button>
        <button
          type="button"
          aria-pressed={interactMode}
          title="Drag from one particle to another to make an interaction (or hold Shift while dragging)"
          onClick={() => setInteractMode((v) => !v)}
          className={`mt-2 w-full rounded-md border px-2 py-1.5 text-left text-sm ${
            interactMode ? "border-[var(--accent)] bg-[var(--chip)] text-[var(--ink)]" : "border-[var(--border)] text-[var(--muted)]"
          }`}
        >
          ⤳ Interact
        </button>
      </nav>
      {creating && (
        <CreateParticleBox
          parent={creating.parent}
          kinds={creating.kinds}
          defaultKind={creating.defaultKind}
          at={creating.at}
          fieldOptions={!creating.parent}
          onDone={(node) => {
            setCreating(null);
            if (!node) return;
            setSelected(node.id);
            say(`Added ${node.title}`);
            window.dispatchEvent(new Event(TREE_CHANGED));
            router.refresh();
          }}
        />
      )}
      {notice && (
        <p role="status" className="absolute bottom-6 left-1/2 -translate-x-1/2 rounded-md border border-[var(--border)] bg-[var(--panel)] px-3 py-1.5 text-sm text-[var(--ink)]">
          {notice}
        </p>
      )}

      <div ref={card} className="pointer-events-none absolute" style={{ left: -9999, top: 0 }}>
        {hov && hov.id !== selected && (
          <div className={`w-60 shadow-2xl ${panel}`} style={{ borderTop: `2px solid ${fieldColour(hov)}` }}>
            <p className="font-mono text-[10.5px] font-medium uppercase tracking-[.1em]" style={{ color: fieldColour(hov) }}>{KIND_OF[particleOf(hov, byId)]}</p>
            <p className="mt-1 font-serif text-[19px] font-semibold leading-tight">{hov.title} <SymbolTex tex={hov.symbol} className="ml-1 text-[16px] font-normal" /></p>
            <p className="mt-0.5 text-[12.5px] text-[var(--muted)]">{pathOf(hov)}</p>
            <p className="mt-2 text-[11.5px] text-[var(--muted)]">Click to select · double-click to open</p>
          </div>
        )}
      </div>

      {sel && (
        <div role="region" aria-label="Selected" className={`absolute right-5 top-5 max-h-[calc(100%-330px)] w-64 space-y-2 overflow-y-auto shadow-2xl ${panel}`} style={{ borderTop: `2px solid ${fieldColour(sel)}` }}>
          <p className="font-mono text-[10.5px] font-medium uppercase tracking-[.1em]" style={{ color: fieldColour(sel) }}>{KIND_OF[particleOf(sel, byId)]}</p>
          <p className="font-serif text-[19px] font-semibold leading-tight">{sel.title} <SymbolTex tex={sel.symbol} className="ml-1 text-[16px] font-normal" /></p>
          <p className="text-[12.5px] text-[var(--muted)]">{pathOf(sel)}</p>
          {selLinks.length > 0 && (
            <ul className="space-y-0.5 text-[12px] text-[var(--muted)]">
              {selLinks.map((l, i) => (
                <li key={i} className="truncate">
                  {l.out ? "→ " : "← "}
                  <span className="text-[var(--ink)]">{l.other}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              className="h-9 rounded-md bg-[var(--ink)] px-3.5 text-[13px] font-medium text-[var(--bg)] active:translate-y-px"
              onClick={() => router.push(`/node/${sel.id}`)}
            >
              Open {KIND_OF[particleOf(sel, byId)].toLowerCase()}
            </button>
            {selChildren.length > 0 && (
              <button type="button" className="h-9 rounded-md border border-[var(--border)] px-3 text-[13px]" onClick={() => toggle(setExpanded, sel.id)}>
                {expanded.has(sel.id) ? "Hide" : "Show"} {selChildren.length} inside
              </button>
            )}
          </div>
          {kindsUnder(particleOf(sel, byId)).length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {kindsUnder(particleOf(sel, byId)).map((k) => (
                <button
                  key={k}
                  type="button"
                  className="h-8 rounded-md border border-[var(--border)] px-2.5 text-[12.5px] active:translate-y-px"
                  onClick={() => {
                    const p = positions.get(sel.id) ?? { x: 0, y: 0 };
                    const kind = particleOf(sel, byId);
                    setCreating({ parent: { id: sel.id, title: sel.title, kind }, kinds: [k], defaultKind: k, at: { x: p.x + 60, y: p.y + 40 } });
                  }}
                >
                  + {KIND_LABEL[k]}
                </button>
              ))}
            </div>
          )}
          <p className="text-[11px] text-[var(--muted)]">Drag to move it (it stays put). Shift-drag to another particle to make an interaction. Double-click a particle to open it, or empty space to make one.</p>
        </div>
      )}
    </div>
  );
}
