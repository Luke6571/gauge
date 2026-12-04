"use client";

import Graph from "graphology";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import Sigma from "sigma";
import { savePositionsAction } from "@/app/actions";
import { collapseGraph, depthForRatio, fieldOf, type Depth, type MapLink, type MapNode } from "@/lib/map/collapse";
import { layoutGraph } from "@/lib/map/layout";
import { colourForField } from "@/lib/theme";
import { ancestorsOf, descendantCounts, dragGroup, LEVEL_LABEL, nodeSize, searchNodes } from "@/lib/map/view";

type Props = { nodes: MapNode[]; links: MapLink[]; types: { name: string; colour: string }[] };

const HIERARCHY = "#e5e5e5";
const MIXED = "#9ca3af";

export function MapView({ nodes, links, types }: Props) {
  const router = useRouter();
  const container = useRef<HTMLDivElement>(null);
  const sigmaRef = useRef<Sigma | null>(null);
  // What the display rules read on every redraw (Sigma 4 takes its reducers once, at startup).
  const look = useRef<{ visible: Set<string>; neighbours: Set<string> | null; focus: string | null }>({
    visible: new Set(),
    neighbours: null,
    focus: null,
  });
  const graphRef = useRef<Graph | null>(null);

  const [depth, setDepth] = useState<Depth>(0);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const fields = useMemo(() => nodes.filter((n) => n.level === "field"), [nodes]);
  const [shownFields, setShownFields] = useState<Set<string>>(() => new Set(fields.map((f) => f.id)));
  const [shownTypes, setShownTypes] = useState<Set<string>>(() => new Set(types.map((t) => t.name)));
  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  // Sigma 4 draws with WebGL 2; checked once (this component only runs in the browser).
  const [noWebgl] = useState(() => !document.createElement("canvas").getContext("webgl2"));

  const view = useMemo(
    () => collapseGraph(nodes, links, { depth, expanded, fields: shownFields, types: shownTypes }),
    [nodes, links, depth, expanded, shownFields, shownTypes],
  );
  const visibleIds = useMemo(() => new Set(view.visible.map((n) => n.id)), [view]);
  const neighbours = useMemo(() => {
    if (!hovered) return null;
    const s = new Set([hovered]);
    for (const e of view.edges) {
      if (e.source === hovered) s.add(e.target);
      if (e.target === hovered) s.add(e.source);
    }
    for (const h of view.hierarchy) {
      if (h.source === hovered) s.add(h.target);
      if (h.target === hovered) s.add(h.source);
    }
    return s;
  }, [hovered, view]);

  // Build the graph and Sigma once: every node is always in it (hidden ones are only hidden),
  // so the zoom scale never jumps as levels appear.
  useEffect(() => {
    if (!container.current || !nodes.length || noWebgl) return;
    const positions = layoutGraph(nodes);
    const fieldIds = fieldOf(nodes);
    const fieldIndex = new Map(nodes.filter((n) => n.level === "field").map((f, i) => [f.id, i]));
    const counts = descendantCounts(nodes);
    const g = new Graph({ multi: true, type: "directed" });
    for (const n of nodes) {
      g.addNode(n.id, {
        ...positions.get(n.id)!,
        label: n.title,
        size: nodeSize(n.level, counts.get(n.id) ?? 0),
        color: colourForField(fieldIndex.get(fieldIds.get(n.id)!) ?? 0, "light"),
        level: n.level,
      });
    }
    graphRef.current = g;

    // Only dragged (pinned) nodes are saved; the rest are laid out fresh on each visit.
    const pinned = new Set(nodes.filter((n) => n.pinned).map((n) => n.id));

    const sigma = new Sigma(g, container.current, {
      settings: {
        enableNodeDrag: true,
        getDraggedNodes: (id) => dragGroup(nodes, id),
        renderEdgeLabels: false,
        labelRenderedSizeThreshold: 6,
        // Sizes are in screen pixels and grow a little as you zoom in (Sigma 4 defaults to map units).
        itemSizesReference: "screen",
        zoomToSizeRatioFunction: (ratio) => Math.sqrt(ratio),
      },
      nodeReducer: (id) => {
        const { visible, neighbours, focus } = look.current;
        if (!visible.has(id)) return { visibility: "hidden" };
        if (neighbours && !neighbours.has(id)) return { color: "#e5e7eb", label: "" };
        if (id === focus) return { highlighted: true, zIndex: 2 };
        return {};
      },
      edgeReducer: (id) => {
        const { neighbours } = look.current;
        if (neighbours && !(neighbours.has(g.source(id)) && neighbours.has(g.target(id)))) return { visibility: "hidden" };
        return {};
      },
    });
    sigmaRef.current = sigma;

    const camera = sigma.getCamera();
    const onCamera = () => setDepth(depthForRatio(camera.ratio));
    camera.on("updated", onCamera);

    let dragged = false;
    sigma.on("nodeDragStart", () => {
      dragged = true;
    });
    sigma.on("nodeDragEnd", ({ node, allDraggedNodes }) => {
      pinned.add(node);
      const rows = allDraggedNodes
        .filter((id) => pinned.has(id))
        .map((id) => ({ id, x: g.getNodeAttribute(id, "x") as number, y: g.getNodeAttribute(id, "y") as number, pinned: true }));
      void savePositionsAction(rows).then((res) => {
        if (!res.ok) window.alert("Couldn’t save where you moved that. It will go back next time you open the map.");
      });
      setTimeout(() => (dragged = false), 0);
    });
    sigma.on("clickNode", ({ node }) => {
      if (!dragged) setSelected(node);
    });
    sigma.on("doubleClickNode", (e) => {
      e.preventSigmaDefault();
      router.push(`/node/${e.node}`);
    });
    sigma.on("clickStage", () => setSelected(null));
    sigma.on("enterNode", ({ node }) => setHovered(node));
    sigma.on("leaveNode", () => setHovered(null));

    return () => {
      camera.off("updated", onCamera);
      sigma.kill();
      sigmaRef.current = null;
      graphRef.current = null;
    };
  }, [nodes, links, router, noWebgl]);

  // Re-draw what's visible: swap the edges, hide nodes, fade non-neighbours on hover.
  useEffect(() => {
    const g = graphRef.current;
    const sigma = sigmaRef.current;
    if (!g || !sigma) return;
    g.clearEdges();
    const colourOf = new Map(types.map((t) => [t.name, t.colour]));
    for (const h of view.hierarchy) g.addEdgeWithKey(`h:${h.source}>${h.target}`, h.source, h.target, { color: HIERARCHY, size: 0.5 });
    for (const e of view.edges) {
      g.addEdgeWithKey(e.key, e.source, e.target, {
        color: e.types.length === 1 ? (colourOf.get(e.types[0]) ?? MIXED) : MIXED,
        size: 1 + Math.log2(e.weight),
        zIndex: 1,
      });
    }
    look.current = { visible: visibleIds, neighbours, focus: hovered ?? selected };
    sigma.refresh();
  }, [view, visibleIds, neighbours, selected, hovered, types]);

  const focus = (id: string) => {
    const sigma = sigmaRef.current;
    setExpanded((prev) => new Set([...prev, ...ancestorsOf(nodes, id)]));
    setSelected(id);
    setQuery("");
    requestAnimationFrame(() => {
      const d = sigma?.getNodeDisplayData(id);
      if (sigma && d) void sigma.getCamera().animate({ x: d.x, y: d.y, ratio: Math.min(sigma.getCamera().ratio, 0.5) }, { duration: 400 });
    });
  };

  const results = searchNodes(nodes, query);
  const sel = nodes.find((n) => n.id === selected);
  const selChildren = sel ? nodes.filter((n) => n.parent_id === sel.id) : [];

  if (noWebgl) {
    return (
      <div role="alert" className="mx-auto max-w-xl space-y-3 p-12 text-neutral-600">
        <p className="font-semibold text-neutral-900">The map can’t draw in this browser right now.</p>
        <p>
          It needs WebGL 2 (graphics acceleration). Your browser supports it, but it seems to be switched off. Turn on
          “Use graphics acceleration when available” in the browser’s settings (in Dia or Chrome: Settings → System), then
          restart the browser.
        </p>
        <p>Your pages are unaffected; open them from the sidebar on the home page.</p>
      </div>
    );
  }
  if (!nodes.length) {
    return <p className="p-12 text-neutral-500">Your map is empty. Add a field (a broad subject like “Physics”) to start your map.</p>;
  }

  return (
    <div className="relative h-[calc(100vh-49px)]">
      <div
        ref={container}
        data-testid="map"
        data-depth={depth}
        data-visible={view.visible.length}
        data-edges={view.edges.length}
        className="absolute inset-0"
      />

      <div className="absolute left-4 top-4 w-64 space-y-3 rounded-lg border bg-white/95 p-3 text-sm shadow">
        <div className="relative">
          <input
            type="search"
            aria-label="Search the map"
            placeholder="Search…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && results[0] && focus(results[0].id)}
            className="w-full rounded border px-2 py-1"
          />
          {query && (
            <ul role="listbox" className="absolute z-10 mt-1 w-full rounded border bg-white shadow">
              {results.map((r) => (
                <li key={r.id} role="option" aria-selected={false} className="cursor-pointer px-2 py-1 hover:bg-blue-50" onMouseDown={() => focus(r.id)}>
                  {r.title} <span className="text-xs text-neutral-400">{r.level}</span>
                </li>
              ))}
              {!results.length && <li className="px-2 py-1 text-neutral-400">No matches</li>}
            </ul>
          )}
        </div>
        <p className="text-xs text-neutral-500" data-testid="zoom-level">
          Showing: {LEVEL_LABEL[depth]} · scroll to zoom
        </p>
        <fieldset>
          <legend className="text-xs font-medium uppercase text-neutral-400">Subjects</legend>
          {fields.map((f, i) => (
            <label key={f.id} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={shownFields.has(f.id)}
                onChange={() =>
                  setShownFields((prev) => {
                    const s = new Set(prev);
                    if (s.has(f.id)) s.delete(f.id);
                    else s.add(f.id);
                    return s;
                  })
                }
              />
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: colourForField(i, "light") }} />
              {f.title}
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend className="text-xs font-medium uppercase text-neutral-400">Links</legend>
          {types.map((t) => (
            <label key={t.name} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={shownTypes.has(t.name)}
                onChange={() =>
                  setShownTypes((prev) => {
                    const s = new Set(prev);
                    if (s.has(t.name)) s.delete(t.name);
                    else s.add(t.name);
                    return s;
                  })
                }
              />
              <span className="inline-block h-0.5 w-3" style={{ background: t.colour }} />
              {t.name.replaceAll("_", " ")}
            </label>
          ))}
        </fieldset>
        <button
          className="text-xs text-blue-600"
          onClick={() => {
            setExpanded(new Set());
            setSelected(null);
            void sigmaRef.current?.getCamera().animate({ x: 0.5, y: 0.5, ratio: 1, angle: 0 }, { duration: 300 });
          }}
        >
          Reset view
        </button>
      </div>

      {sel && (
        <div role="region" aria-label="Selected" className="absolute right-4 top-4 w-64 space-y-2 rounded-lg border bg-white p-3 text-sm shadow">
          <p className="text-xs uppercase text-neutral-400">{sel.level}</p>
          <p className="font-semibold">{sel.title}</p>
          <div className="flex gap-3">
            <button className="text-blue-600" onClick={() => router.push(`/node/${sel.id}`)}>
              Open page
            </button>
            {selChildren.length > 0 && (
              <button
                className="text-blue-600"
                onClick={() =>
                  setExpanded((prev) => {
                    const s = new Set(prev);
                    if (s.has(sel.id)) s.delete(sel.id);
                    else s.add(sel.id);
                    return s;
                  })
                }
              >
                {expanded.has(sel.id) ? "Hide" : "Show"} {selChildren.length} inside
              </button>
            )}
          </div>
          <p className="text-xs text-neutral-400">Drag to move it (it stays put). Double-click a node to open it.</p>
        </div>
      )}
    </div>
  );
}
