"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { createNodeAction, listAllNodesAction } from "@/app/actions";
import { childLevel } from "@/lib/levels";
import { kindOf, kindOfLevel, kindsUnder, kindWord } from "@/lib/particles";
import type { GraphNode, NodeLevel } from "@/lib/types";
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

/** Notion-style page tree: every field, topic, concept and detail. */
export function Sidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const currentId = pathname.startsWith("/node/") ? pathname.split("/")[2] : null;
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [open, setOpen] = useState<Set<string>>(readOpen);
  const [version, setVersion] = useState(0);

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

  // Always reveal the current page.
  const shown = useMemo(
    () => new Set([...open, ...(currentId ? ancestorIds(nodes, currentId) : [])]),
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

  async function add(parent: GraphNode | null, level?: NodeLevel) {
    const label = kindWord(level ? kindOf(level, parent?.level ?? null) : parent ? kindsUnder(kindOfLevel(parent.level))[0] : "field");
    const title = window.prompt(`New ${label} name`);
    if (!title?.trim()) return;
    const res = await createNodeAction(title, parent?.id ?? null, level);
    if (!res.ok) return window.alert(res.error);
    if (parent) setOpen((prev) => new Set([...prev, parent.id]));
    load();
    router.push(`/node/${res.data.id}`);
  }

  const renderItem = (item: TreeItem, depth: number) => {
    const isOpen = shown.has(item.id);
    const canHaveChildren = childLevel(item.level) !== null;
    return (
      <li key={item.id}>
        <div
          className={`group flex items-center gap-1 rounded px-1 py-0.5 text-sm hover:bg-neutral-100 ${
            item.id === currentId ? "bg-neutral-200 font-medium" : ""
          }`}
          style={{ paddingLeft: depth * 12 + 4 }}
        >
          <button
            aria-label={isOpen ? "Collapse" : "Expand"}
            onClick={() => toggle(item.id)}
            className={`w-4 text-neutral-400 ${item.children.length ? "" : "invisible"}`}
          >
            {isOpen ? "▾" : "▸"}
          </button>
          <Link href={`/node/${item.id}`} className="flex-1 truncate">
            {item.title}
          </Link>
          {canHaveChildren && (
            <button
              aria-label={`Add ${kindWord(kindsUnder(kindOfLevel(item.level))[0])} to ${item.title}`}
              onClick={() => add(item)}
              className="invisible px-1 text-neutral-400 hover:text-black group-hover:visible"
            >
              +
            </button>
          )}
          {item.level === "field" && (
            <button
              aria-label={`Add lepton to ${item.title}`}
              title="Add a lepton straight under this field"
              onClick={() => add(item, "concept")}
              className="invisible whitespace-nowrap px-1 text-xs text-neutral-400 hover:text-black group-hover:visible"
            >
              + lepton
            </button>
          )}
        </div>
        {isOpen && item.children.length > 0 && <ul>{item.children.map((c) => renderItem(c, depth + 1))}</ul>}
      </li>
    );
  };

  return (
    <aside className="w-64 shrink-0 overflow-y-auto border-r bg-neutral-50 p-2" aria-label="Particles">
      <ul>{buildTree(nodes).map((t) => renderItem(t, 0))}</ul>
      <button onClick={() => add(null)} className="mt-2 w-full rounded px-2 py-1 text-left text-sm text-neutral-500 hover:bg-neutral-100">
        + Add field
      </button>
    </aside>
  );
}
