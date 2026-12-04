"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { listAllNodesAction } from "@/app/actions";
import { kindOf, kindsUnder, kindWord, type ParticleKind } from "@/lib/particles";
import { fieldColour } from "@/lib/theme";
import type { GraphNode } from "@/lib/types";
import { CreateParticleBox, type CreateParent } from "./CreateParticleBox";
import { ParticleGlyph } from "./ParticleGlyph";
import { useSurfaceTheme } from "./use-theme";
import { ancestorIds, buildTree, type TreeItem } from "./sidebar-tree";

export const TREE_CHANGED = "gauge:tree-changed";
const OPEN_KEY = "gauge:sidebar-open";

function readOpen(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    return new Set(JSON.parse(localStorage.getItem(OPEN_KEY) ?? "[]"));
  } catch {
    return new Set();
  }
}

/** The particle tree: fields are folders of hadrons and leptons; hadrons hold quarks; neutrinos sit under quarks and leptons. */
export function Sidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const currentId = pathname.startsWith("/node/") ? pathname.split("/")[2] : null;
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [open, setOpen] = useState<Set<string>>(readOpen);
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState<{ parent: CreateParent | null; kinds: ParticleKind[]; fieldOptions?: boolean } | null>(null);
  const theme = useSurfaceTheme();

  const load = () => setVersion((v) => v + 1);

  useEffect(() => {
    let cancelled = false;
    listAllNodesAction().then((res) => {
      if (!cancelled && res.ok) setNodes(res.data);
    });
    return () => {
      cancelled = true;
    };
  }, [version]);

  useEffect(() => {
    window.addEventListener(TREE_CHANGED, load);
    return () => window.removeEventListener(TREE_CHANGED, load);
  }, []);

  // Always reveal the current particle and what it holds.
  const shown = useMemo(
    () => new Set([...open, ...(currentId ? [currentId, ...ancestorIds(nodes, currentId)] : [])]),
    [open, nodes, currentId],
  );

  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      localStorage.setItem(OPEN_KEY, JSON.stringify([...next]));
      return next;
    });

  function created(node: GraphNode | null, parent: CreateParent | null) {
    setCreating(null);
    if (!node) return;
    if (parent) setOpen((prev) => new Set([...prev, parent.id]));
    load();
    router.push(`/node/${node.id}`);
  }

  const renderItem = (item: TreeItem, depth: number, parentLevel: GraphNode["level"] | null, colour: string) => {
    const isOpen = shown.has(item.id);
    const kind = kindOf(item.level, parentLevel);
    const childKinds = kindsUnder(kind);
    const hasToggle = item.children.length > 0 || kind === "field";
    return (
      <li key={item.id}>
        <div
          className={`group flex items-center gap-1.5 rounded px-1 py-0.5 text-sm hover:bg-[var(--chip)] ${
            item.id === currentId ? "bg-[var(--chip)] font-medium" : ""
          }`}
          style={{ paddingLeft: depth * 12 + 4 }}
        >
          <button
            aria-label={`${isOpen ? "Collapse" : "Expand"} ${item.title}`}
            aria-expanded={hasToggle ? isOpen : undefined}
            onClick={() => toggle(item.id)}
            className={`w-4 text-[var(--muted)] ${hasToggle ? "" : "invisible"}`}
          >
            {isOpen ? "▾" : "▸"}
          </button>
          <ParticleGlyph kind={kind} size={kind === "field" ? 14 : 12} colour={colour} />
          <Link href={`/node/${item.id}`} className="flex-1 truncate">
            {item.title}
          </Link>
          {childKinds.length > 0 && (
            <button
              aria-label={`Add ${childKinds.map(kindWord).join(" or ")} to ${item.title}`}
              onClick={() => setCreating({ parent: { id: item.id, title: item.title, kind }, kinds: childKinds })}
              className="invisible px-1 text-[var(--muted)] hover:text-[var(--ink)] group-hover:visible focus:visible"
            >
              +
            </button>
          )}
        </div>
        {isOpen && item.children.length > 0 && (
          <ul>{item.children.map((c) => renderItem(c, depth + 1, item.level, colour))}</ul>
        )}
        {isOpen && kind === "field" && item.children.length === 0 && (
          <p className="py-0.5 text-xs italic text-[var(--muted)]" style={{ paddingLeft: (depth + 1) * 12 + 26 }}>
            Empty
          </p>
        )}
      </li>
    );
  };

  const tree = buildTree(nodes);
  return (
    <aside className="w-64 shrink-0 overflow-y-auto border-r border-[var(--border)] bg-[var(--panel)] p-2" aria-label="Particles">
      <ul>{tree.map((t, i) => renderItem(t, 0, null, fieldColour(t.colour, i, theme)))}</ul>
      <button
        onClick={() => setCreating({ parent: null, kinds: ["field"], fieldOptions: true })}
        className="mt-2 w-full rounded px-2 py-1 text-left text-sm text-[var(--muted)] hover:bg-[var(--chip)]"
      >
        + Add field
      </button>
      {creating && (
        <CreateParticleBox
          parent={creating.parent}
          kinds={creating.kinds}
          fieldOptions={creating.fieldOptions}
          onDone={(node) => created(node, creating.parent)}
        />
      )}
    </aside>
  );
}
