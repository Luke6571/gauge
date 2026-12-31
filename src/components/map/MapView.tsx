"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { savePositionsAction } from "@/app/actions";
import { depthForRatio, type Depth, type MapLink, type MapNode } from "@/lib/map/collapse";
import { hadronRadii, layoutGraph, mergePositions, roomScale } from "@/lib/map/layout";
import { buildScene, neighboursOf, particleOf, type InteractionKind, type Particle } from "@/lib/map/physics";
import { INTERACTION_LABEL, KIND_LABEL, kindsUnder } from "@/lib/particles";
import { mapLines } from "@/lib/map/lines";
import { placeAt, type Placement } from "@/lib/map/place";
import { CreateParticleBox } from "../CreateParticleBox";
import { popIn } from "../motion";
import { SearchField } from "../SearchField";
import { TREE_CHANGED } from "../Sidebar";
import { ancestorsOf, dragGroup, linksBehind, searchNodes } from "@/lib/map/view";
import { byOrder } from "@/lib/order";
import { fieldColour as colourOfField } from "@/lib/theme";
import { useCollapsed } from "../use-collapsed";
import { useTheme } from "../use-theme";
import { FieldCanvas, type FieldCanvasHandle } from "./FieldCanvas";
import { LineSample } from "./LineSample";
import { PanelHeading } from "./PanelHeading";
import { SymbolTex } from "../SymbolTex";

type Props = { nodes: MapNode[]; links: MapLink[]; types: { name: string; colour: string }[] };

/** For a map of a few fields; a wide one has to be zoomed in further for the same room (`scalesFor`). */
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
const panel = "rounded-2xl bg-[var(--menu)] p-4 text-[var(--ink)] shadow-[0_6px_24px_var(--shadow)]";
const LINKS_SHOWN = 6;
const scalesFor = (room: number) => SCALES.map((s, i) => (i ? { ...s, ratio: s.ratio * room } : s));
/** The ruler reads 0 to 300, a hundred for each scale; between scales it is even in how much bigger things get. */
const rulerOf = (ratio: number, scales: typeof SCALES) => {
  const i = scales.findIndex((s, k) => k + 1 < scales.length && ratio >= scales[k + 1].ratio);
  if (i < 0) return 300;
  const u = Math.log(ratio / scales[i].ratio) / Math.log(scales[i + 1].ratio / scales[i].ratio);
  return Math.max(0, (i + u) * 100);
};
const ratioAt = (ruler: number, scales: typeof SCALES) => {
  const i = Math.min(scales.length - 2, Math.floor(ruler / 100));
  return scales[i].ratio * (scales[i + 1].ratio / scales[i].ratio) ** (ruler / 100 - i);
};

export function MapView({ nodes, links }: Props) {
  const router = useRouter();
  const theme = useTheme();
  const canvas = useRef<FieldCanvasHandle>(null);
  const card = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLInputElement>(null);
  const turning = useRef(false);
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
  const [hoveredLine, setHoveredLine] = useState<string | null>(null);
  const [paused, togglePaused] = useCollapsed("map-motion");
  const [fieldsCollapsed, toggleFields] = useCollapsed("map-fields");
  const [interactionsCollapsed, toggleInteractions] = useCollapsed("map-interactions");
  const [selected, setSelected] = useState<string | null>(focusId);
  const [query, setQuery] = useState("");

  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const radii = useMemo(() => hadronRadii(nodes, positions), [nodes, positions]);
  const bounds = useMemo(() => [...positions.values()], [positions]);
  const room = useMemo(() => roomScale(positions.values()), [positions]);
  const scales = useMemo(() => scalesFor(room), [room]);
  const scene = useMemo(
    () => buildScene({ nodes, links, positions, radii, depth, expanded, fields: shownFields, kinds: shownKinds }),
    [nodes, links, positions, radii, depth, expanded, shownFields, shownKinds],
  );
  // The lines follow what is dragged, as often as working them out leaves time for.
  const [lines, setLines] = useState(() => mapLines(nodes, positions, shownFields));
  const linesFor = useRef<unknown[]>([nodes, positions, shownFields]);
  const linesDue = useRef(0);
  useEffect(() => {
    const now = [nodes, positions, shownFields];
    if (now.every((x, i) => x === linesFor.current[i])) return;
    const t = setTimeout(
      () => {
        linesFor.current = now;
        const t0 = performance.now();
        setLines(mapLines(nodes, positions, shownFields));
        const t1 = performance.now();
        linesDue.current = t1 + Math.max(40, 2 * (t1 - t0));
      },
      Math.max(0, linesDue.current - performance.now()),
    );
    return () => clearTimeout(t);
  }, [nodes, positions, shownFields]);
  // The interaction line under the pointer, with the links it stands for (several may be drawn as one).
  const line = useMemo(() => {
    const i = hoveredLine ? scene.interactions.find((x) => x.key === hoveredLine) : undefined;
    if (!i) return null;
    const a = byId.get(i.source)!;
    const b = byId.get(i.target)!;
    const behind = linksBehind(nodes, links, new Set(scene.nodes.map((n) => n.id)), a.id, b.id);
    // A link drawn between its own two ends adds nothing to the heading.
    const inside = [...new Map(behind.filter((l) => l.from !== a.id || l.to !== b.id).map((l) => [`${l.from}~${l.to}`, l])).values()];
    return { ...i, a, b, inside };
  }, [hoveredLine, scene, byId, nodes, links]);
  const neighbours = useMemo(
    () =>
      line
        ? new Set([line.a.id, line.b.id, line.a.parent_id, line.b.parent_id].filter((id) => id !== null))
        : neighboursOf(scene, hovered ?? selected),
    [line, scene, hovered, selected],
  );
  // A selected page hidden at this scale (e.g. a quark seen from Fields) highlights nothing.
  const focus = neighbours && !line ? (hovered ?? selected) : null;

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
    if (p) canvas.current?.animateTo(p.x, p.y, isField ? scales[1].ratio : scales[2].ratio);
    // Only on arrival with a focus; later moves are the user's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId]);

  const [creating, setCreating] = useState<(Placement & { at: { x: number; y: number } }) | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const say = (text: string) => {
    setNotice(text);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 3000);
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
    if (p) canvas.current?.animateTo(p.x, p.y, Math.min(ratio.current, scales[2].ratio));
  };

  /** Scale buttons glide towards the selected page, else the nearest field (or hadron, when zooming past Hadrons). */
  const zoomToScale = (target: number) => {
    const c = canvas.current;
    if (!c) return;
    const at = selected ? positions.get(selected) : undefined;
    if (at) return c.animateTo(at.x, at.y, target);
    const level = target < scales[1].ratio ? "topic" : "field";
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
  // Once quarks show, the pointer is nearly always inside some hadron: its card would only be in the way.
  const overOpenHadron = depth >= 2 && scene.nodes.find((n) => n.id === hovered)?.particle === "hadron";
  const hov = hovered && !overOpenHadron ? byId.get(hovered) : undefined;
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
      className="relative h-[calc(100vh-64px)] overflow-hidden"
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
          lines={lines}
          bounds={bounds}
          room={room}
          selected={selected}
          theme={theme}
          paused={paused}
          focus={focus}
          neighbours={neighbours}
          onCamera={(r) => {
            ratio.current = r;
            if (ruler.current && !turning.current) ruler.current.value = String(rulerOf(r, scales));
            setDepth(depthForRatio(r / room));
          }}
          line={line?.key ?? null}
          onHover={(id, key) => {
            setHovered(id);
            setHoveredLine(key);
          }}
          onSelect={setSelected}
          onOpen={(id) => router.push(`/node/${id}`)}
          onDrag={onDrag}
          onCreateAt={(x, y) => setCreating({ ...placeAt(scene, x, y), at: { x, y } })}
        />
      </div>

      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-56 bg-gradient-to-b from-transparent to-[var(--bg)] to-60%" />

      <div className="absolute left-4 top-1 z-10 w-60 md:left-6">
        <div className="relative">
          <SearchField
            label="Search the map"
            placeholder="Find a particle"
            ground="var(--menu)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || !results[0]) return;
              focusOn(results[0].id);
              e.currentTarget.blur(); // so the arrow keys move the map
            }}
          />
          {query && (
            <ul ref={popIn} role="listbox" className="absolute z-10 mt-1 w-full overflow-hidden rounded-2xl bg-[var(--menu)] text-[15px] shadow-lg">
              {results.map((r) => (
                <li key={r.id} role="option" aria-selected={false} className="cursor-pointer px-3 py-2 hover:bg-[var(--chip)]" onMouseDown={() => focusOn(r.id)}>
                  {r.title} <span className="text-sm text-[var(--muted)]">{KIND_OF[particleOf(r, byId)]}</span>
                </li>
              ))}
              {!results.length && <li className="px-3 py-2 text-[var(--muted)]">No matches</li>}
            </ul>
          )}
        </div>
      </div>

      <fieldset className="absolute left-4 min-w-0 max-md:right-4 max-md:top-12 md:bottom-6 md:left-6 md:w-56 md:bg-[color-mix(in_srgb,var(--bg)_93%,transparent)] md:shadow-[0_0_22px_22px_color-mix(in_srgb,var(--bg)_93%,transparent)]">
        <legend className="sr-only">Fields</legend>
        <div className="max-md:hidden">
          <PanelHeading title="Fields" collapsed={fieldsCollapsed} onToggle={toggleFields} />
        </div>
        {!fieldsCollapsed && (
          <div className="max-h-[34vh] overflow-y-auto max-md:flex max-md:gap-5 max-md:overflow-x-auto max-md:whitespace-nowrap">
            {fields.map((f, i) => (
              <label key={f.id} className="relative flex min-h-9 cursor-pointer items-center gap-2.5 rounded-full has-[:focus-visible]:outline-2 max-md:shrink-0">
                <input type="checkbox" className="absolute inset-0 cursor-pointer opacity-0" checked={shownFields.has(f.id)} onChange={() => toggle(setOffFields, f.id)} />
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ background: shownFields.has(f.id) ? colourOfField(f.colour, i, theme) : "transparent", border: `1.5px solid ${colourOfField(f.colour, i, theme)}` }}
                />
                <span className={`truncate ${shownFields.has(f.id) ? "" : "text-[var(--muted)]"}`}>{f.title}</span>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      <fieldset className="absolute bottom-6 right-6 w-48 max-lg:hidden">
        <legend className="sr-only">Interactions</legend>
        <PanelHeading title="Interactions" collapsed={interactionsCollapsed} onToggle={toggleInteractions} />
        {!interactionsCollapsed &&
          KINDS.map(({ kind, label }) => (
            <label key={kind} className={`relative flex min-h-8 cursor-pointer items-center gap-3 rounded-full text-[15px] text-[var(--muted)] has-[:focus-visible]:outline-2 ${shownKinds.has(kind) ? "" : "opacity-40"}`}>
              <input type="checkbox" className="absolute inset-0 cursor-pointer opacity-0" checked={shownKinds.has(kind)} onChange={() => toggle(setShownKinds, kind)} />
              <LineSample kind={kind} colour="currentColor" />
              {label}
            </label>
          ))}
      </fieldset>

      <nav aria-label="Zoom level" className="absolute bottom-3 left-1/2 w-[min(540px,calc(100%-3rem))] -translate-x-1/2 md:bottom-6 md:w-[min(540px,42vw)]">
        <input
          ref={ruler}
          type="range"
          aria-label="Zoom"
          min={0}
          max={300}
          step="any"
          defaultValue={0}
          className="gauge-ruler"
          onPointerDown={() => (turning.current = true)}
          onPointerUp={() => (turning.current = false)}
          onPointerCancel={() => (turning.current = false)}
          onChange={(e) => canvas.current?.zoomTo(ratioAt(Number(e.currentTarget.value), scales))}
        />
        <div className="-mx-3 flex justify-between">
          {scales.map((s, i) => (
            <button
              key={s.label}
              type="button"
              aria-pressed={depth === i}
              data-label={s.label}
              onClick={() => zoomToScale(s.ratio)}
              className={`gauge-nav text-[15px] ${depth === i ? "font-semibold !text-[var(--ink)]" : ""}`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="flex items-center justify-center gap-5 text-sm text-[var(--muted)]">
          <button type="button" aria-label="Zoom out" title="Zoom out (A)" aria-keyshortcuts="A" onClick={() => canvas.current?.zoomTo(ratio.current * 1.8)} className="h-8 w-8 text-lg hover:text-[var(--ink)]">−</button>
          <button
            type="button"
            className="h-8 hover:text-[var(--ink)]"
            onClick={() => {
              setExpanded(new Set());
              setSelected(null);
              canvas.current?.reset();
            }}
          >
            Reset view
          </button>
          <button type="button" aria-label="Zoom in" title="Zoom in (S)" aria-keyshortcuts="S" onClick={() => canvas.current?.zoomTo(ratio.current / 1.8)} className="h-8 w-8 text-lg hover:text-[var(--ink)]">+</button>
          <button type="button" aria-label={paused ? "Play the fields" : "Pause the fields"} onClick={togglePaused} className="h-8 w-12 hover:text-[var(--ink)] motion-reduce:hidden">
            {paused ? "Play" : "Pause"}
          </button>
        </div>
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
        <p role="status" className="gauge-rise absolute bottom-40 left-1/2 -translate-x-1/2 rounded-full bg-[var(--menu)] px-4 py-2 text-[var(--ink)]">
          {notice}
        </p>
      )}

      <div ref={card} className="pointer-events-none absolute z-10" style={{ left: -9999, top: 0 }}>
        {line && (
          <div role="tooltip" className={`gauge-rise w-64 ${panel}`}>
            <p className="flex items-center gap-2 text-sm text-[var(--muted)]">
              {INTERACTION_LABEL[line.kind]} {line.weight > 1 && `×${line.weight}`}
            </p>
            {[line.a, line.b].map((n, i) => (
              <div key={n.id} className="mt-1">
                {i === 1 && <p className="text-[11.5px] text-[var(--muted)]">interacts with</p>}
                <p className="font-serif text-[17px] font-semibold leading-tight" style={{ color: fieldColour(n) }}>
                  {n.title} <SymbolTex tex={n.symbol} className="ml-1 text-[15px] font-normal" />
                </p>
              </div>
            ))}
            {line.inside.length > 0 && (
              <ul className="mt-2 space-y-1 border-t border-[var(--border)] pt-2 text-[12.5px]">
                {line.inside.slice(0, LINKS_SHOWN).map((l) => (
                  <li key={`${l.from}~${l.to}`}>
                    {byId.get(l.from)?.title} <span className="text-[var(--muted)]">↔</span> {byId.get(l.to)?.title}
                  </li>
                ))}
                {line.inside.length > LINKS_SHOWN && <li className="text-[var(--muted)]">and {line.inside.length - LINKS_SHOWN} more</li>}
              </ul>
            )}
          </div>
        )}
        {hov && hov.id !== selected && (
          <div key={hov.id} className={`gauge-rise w-60 ${panel}`}>
            <p className="text-sm" style={{ color: fieldColour(hov) }}>{KIND_OF[particleOf(hov, byId)]}</p>
            <p className="mt-1 font-serif text-[19px] font-semibold leading-tight">{hov.title} <SymbolTex tex={hov.symbol} className="ml-1 text-[16px] font-normal" /></p>
            <p className="mt-0.5 text-[12.5px] text-[var(--muted)]">{pathOf(hov)}</p>
            <p className="mt-2 text-[11.5px] text-[var(--muted)]">Click to select · double-click to open</p>
          </div>
        )}
      </div>

      {sel && (
        <div key={sel.id} ref={popIn} role="region" aria-label="Selected" className="absolute right-4 top-24 max-h-[calc(100%-330px)] w-[min(18rem,calc(100%-2rem))] space-y-3 overflow-y-auto bg-[var(--bg)] text-[15px] shadow-[0_0_34px_30px_var(--bg)] md:right-8 md:top-4">
          <p className="font-serif text-4xl leading-tight">{sel.title} <SymbolTex tex={sel.symbol} className="ml-1 text-[16px] font-normal" /></p>
          <p className="text-[var(--muted)]">{particleOf(sel, byId) === "field" ? "A field" : `A ${KIND_OF[particleOf(sel, byId)].toLowerCase()} ${pathOf(sel)}`}</p>
          {selLinks.length > 0 && (
            <ul className="space-y-0.5 text-sm text-[var(--muted)]">
              {selLinks.map((l, i) => (
                <li key={i} className="truncate">
                  {l.out ? "→ " : "← "}
                  <span className="text-[var(--ink)]">{l.other}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="h-11 rounded-full bg-[var(--ink)] px-5 font-semibold text-[var(--bg)] active:translate-y-px"
              onClick={() => router.push(`/node/${sel.id}`)}
            >
              Open {KIND_OF[particleOf(sel, byId)].toLowerCase()}
            </button>
            <button type="button" className="h-11 px-3" onClick={() => setSelected(null)}>
              Close
            </button>
            {selChildren.length > 0 && (
              <button type="button" className="h-11 rounded-full border border-[var(--border)] px-4" onClick={() => toggle(setExpanded, sel.id)}>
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
                  className="h-8 rounded-full border border-[var(--border)] px-3 text-sm active:translate-y-px"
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
          <p className="text-sm text-[var(--muted)]">Drag to move it (it stays put). Double-click a particle to open it, or empty space to make one.</p>
        </div>
      )}
    </div>
  );
}
