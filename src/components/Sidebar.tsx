"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { listAllNodesAction, placeAction, renameNodeAction, updateNodeAction } from "@/app/actions";
import { kindOf, kindsUnder, type ParticleKind } from "@/lib/particles";
import { dropRefusal, kindAfterDrop } from "@/lib/placing";
import { startMove } from "@/lib/pending-moves";
import { oneAtATime } from "@/lib/reorder";
import { fieldColour, readFont } from "@/lib/theme";
import type { GraphNode } from "@/lib/types";
import { ConvertDialog, type Conversion } from "./ConvertDialog";
import { CreateParticleBox, type CreateParent } from "./CreateParticleBox";
import { DeleteDialog } from "./DeleteDialog";
import { ColourBox, FontBox } from "./FieldBox";
import { ParticleGlyph } from "./ParticleGlyph";
import { RowMenu, type RowAction } from "./RowMenu";
import { SymbolBox } from "./SymbolBox";
import { useTheme } from "./use-theme";
import { ancestorIds, buildTree, type TreeItem } from "./sidebar-tree";
import { pushUndo, showNote } from "./UndoHost";

type Zone = "before" | "after" | "inside";
type FieldPatch = Parameters<typeof updateNodeAction>[1] & Pick<GraphNode, "colour" | "font" | "hidden">;
/** A colour input needs #rrggbb; palette colours may be written otherwise. */
const toHex = (c: string) => (/^#[0-9a-fA-F]{6}$/.test(c) ? c : "#888888");
type Drop = { id: string; parentId: string; beforeId: string | null; expect: ParticleKind };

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
  const theme = useTheme();
  // Dragging one of a field's hadrons or leptons: which one, and the row it would land before.
  const saves = useRef(oneAtATime());
  const [saving, setSaving] = useState(0);
  // Dragging a particle: which one, and the row and part of it it would land on.
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<{ id: string; zone: Zone } | null>(null);
  const [asking, setAsking] = useState<{ drop: Drop; change: Conversion } | null>(null);
  // The ⋯ menu, the rename box and the symbol box: which row, and where on screen.
  const [menu, setMenu] = useState<{ id: string; anchor: DOMRect } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  // A field's colour or font box, from its ⋯ menu.
  const [looks, setLooks] = useState<{ id: string; what: "colour" | "font"; anchor: DOMRect } | null>(null);
  const closeLooks = useCallback(() => setLooks(null), []);
  const colourTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [deleting, setDeleting] = useState<TreeItem | null>(null);
  const [symbolFor, setSymbolFor] = useState<{ id: string; anchor: DOMRect } | null>(null);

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

  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const kindOfId = (id: string): ParticleKind => {
    const n = byId.get(id)!;
    return kindOf(n.level, n.parent_id ? (byId.get(n.parent_id)?.level ?? null) : null);
  };
  const inside = (id: string, of: string): boolean => id === of || ancestorIds(nodes, id).includes(of);

  /** Run a ⋯ menu action on a row. */
  function act(item: TreeItem, a: RowAction, anchor: DOMRect) {
    setMenu(null);
    const kind = kindOfId(item.id);
    if (typeof a === "object") return setCreating({ parent: { id: item.id, title: item.title, kind }, kinds: [a.add] });
    if (a === "rename") return setRenaming(item.id);
    if (a === "symbol") return setSymbolFor({ id: item.id, anchor });
    if (a === "colour" || a === "font") return setLooks({ id: item.id, what: a, anchor });
    if (a === "hide") return void saveField(item.id, { hidden: !item.hidden });
    setDeleting(item);
  }

  function deleted(item: TreeItem) {
    setDeleting(null);
    load();
    if (currentId && inside(currentId, item.id)) router.push(item.parent_id ? `/node/${item.parent_id}` : "/");
    else router.refresh();
  }

  async function rename(item: TreeItem, title: string | null) {
    setRenaming(null);
    if (title === null || !title.trim() || title.trim() === item.title) return;
    setNodes((prev) => prev.map((n) => (n.id === item.id ? { ...n, title: title.trim() } : n)));
    const res = await renameNodeAction(item.id, title.trim());
    if (!res.ok) showNote(res.error);
    load();
    router.refresh();
  }

  /** Change a field's colour, font or place on the map: shown at once, put back if it can't be saved. */
  async function saveField(id: string, patch: FieldPatch) {
    setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, ...patch } : n)));
    const res = await updateNodeAction(id, patch);
    if (!res.ok) showNote(res.error);
    load();
    router.refresh();
  }

  function pickColour(id: string, colour: string | null) {
    setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, colour } : n)));
    // The picker reports every shade while dragging; save once it settles.
    clearTimeout(colourTimer.current);
    colourTimer.current = setTimeout(() => void saveField(id, { colour }), colour ? 400 : 0);
  }

  async function saveSymbol(id: string, tex: string) {
    setSymbolFor(null);
    const res = await updateNodeAction(id, { symbol: tex });
    if (!res.ok) return showNote(res.error);
    load();
    router.refresh();
  }

  /** Which part of the row the pointer is over: its middle puts it inside; its edges, before or after (not on fields). */
  function zoneAt(e: React.DragEvent, item: TreeItem): Zone | null {
    if (!drag || inside(item.id, drag)) return null;
    const r = e.currentTarget.getBoundingClientRect();
    const y = (e.clientY - r.top) / r.height;
    if (item.level !== "field" && y < 0.25) return "before";
    if (item.level !== "field" && y > 0.75) return "after";
    return kindOfId(item.id) === "neutrino" ? null : "inside";
  }

  /** Save a drop (one at a time, in order), then remember it for ⌘Z. */
  function commit({ id, parentId, beforeId, expect }: Drop) {
    setSaving((n) => n + 1);
    const settle = startMove();
    saves
      .current(() => placeAction(id, parentId, beforeId, expect))
      .then((res) => {
        if (!res.ok) return showNote(res.error);
        pushUndo(res.data);
        router.refresh();
      })
      .catch(() => showNote("Couldn't save that move"))
      .finally(() => {
        settle();
        setSaving((n) => n - 1);
        load();
      });
  }

  /** A drop on a row: check it here (the server checks again), ask when the kind changes, else save. */
  function dropOn(item: TreeItem, zone: Zone, siblings: TreeItem[]) {
    const id = drag!;
    const parentId = zone === "inside" ? item.id : item.parent_id!;
    const rest = (zone === "inside" ? item.children : siblings).filter((x) => x.id !== id);
    const at = rest.findIndex((x) => x.id === item.id);
    const beforeId = zone === "inside" ? null : zone === "before" ? item.id : (rest[at + 1]?.id ?? null);
    const node = byId.get(id)!;
    if (zone !== "inside" && node.parent_id === parentId) {
      const now = siblings.findIndex((x) => x.id === id);
      if ((siblings[now + 1]?.id ?? null) === beforeId) return; // already there
    }
    const from = kindOfId(id);
    const into = kindOfId(parentId);
    const refusal = dropRefusal(from, nodes.filter((n) => n.parent_id === id).map((n) => kindOfId(n.id)), into);
    if (refusal) return showNote(refusal);
    const to = kindAfterDrop(from, into)!;
    const drop = { id, parentId, beforeId, expect: to };
    if (to === from) commit(drop);
    else setAsking({ drop, change: { title: node.title, from, to, where: byId.get(parentId)!.title } });
  }

  const renderItem = (item: TreeItem, depth: number, parentLevel: GraphNode["level"] | null, colour: string, siblings: TreeItem[] = []) => {
    const isOpen = shown.has(item.id);
    const kind = kindOf(item.level, parentLevel);
    // Anything but a field can be dragged: onto a row's middle (inside it) or its edges (before or after it).
    const movable = item.level !== "field";
    const zone = over?.id === item.id ? over.zone : null;
    const ring = zone === "before" ? "inset 0 2px 0 var(--ink)" : zone === "after" ? "inset 0 -2px 0 var(--ink)" : zone === "inside" ? "inset 0 0 0 1px var(--ink)" : undefined;
    const childKinds = kindsUnder(kind);
    const hasToggle = item.children.length > 0 || kind === "field";
    return (
      <li key={item.id}>
        <div
          className={`group flex items-center gap-1.5 rounded px-1 py-0.5 text-sm hover:bg-[var(--chip)] ${
            item.id === currentId ? "bg-[var(--chip)] font-medium" : ""
          }`}
          style={{ paddingLeft: depth * 12 + 4, boxShadow: ring }}
          data-drop={zone ?? undefined}
          draggable={movable}
          onDragStart={(e) => {
            if (!movable) return;
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", item.id);
            setDrag(item.id);
          }}
          onDragOver={(e) => {
            const z = zoneAt(e, item);
            if (!z) return;
            e.preventDefault();
            if (zone !== z) setOver({ id: item.id, zone: z });
          }}
          onDragLeave={() => over?.id === item.id && setOver(null)}
          onDrop={(e) => {
            const z = zoneAt(e, item);
            if (!z) return;
            e.preventDefault();
            setOver(null);
            dropOn(item, z, siblings);
            setDrag(null);
          }}
          onDragEnd={() => {
            setDrag(null);
            setOver(null);
          }}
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
          {renaming === item.id ? (
            <RenameInput title={item.title} onDone={(t) => void rename(item, t)} />
          ) : (
            <Link href={`/node/${item.id}`} className="flex-1 truncate">
              {item.title}
            </Link>
          )}
          <button
            type="button"
            aria-label={`More for ${item.title}`}
            aria-haspopup="menu"
            aria-expanded={menu?.id === item.id}
            onClick={(e) => setMenu({ id: item.id, anchor: e.currentTarget.getBoundingClientRect() })}
            className={`px-1 text-[var(--muted)] hover:text-[var(--ink)] focus:visible group-hover:visible ${menu?.id === item.id ? "visible" : "invisible"}`}
          >
            ⋯
          </button>
          {menu?.id === item.id && (
            <RowMenu anchor={menu.anchor} kinds={childKinds} field={kind === "field" ? { hidden: !!item.hidden } : undefined} onPick={(a) => void act(item, a, menu.anchor)} onClose={() => setMenu(null)} />
          )}
        </div>
        {isOpen && item.children.length > 0 && (
          <ul>{item.children.map((c) => renderItem(c, depth + 1, item.level, colour, item.children))}</ul>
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
  const looksAt = looks ? tree.find((t) => t.id === looks.id) : undefined;
  return (
    <aside className="w-64 shrink-0 overflow-y-auto border-r border-[var(--border)] bg-[var(--panel)] p-2" aria-label="Particles" aria-busy={saving > 0}>
      <ul>{tree.map((t, i) => renderItem(t, 0, null, fieldColour(t.colour, i, theme)))}</ul>
      <button
        onClick={() => setCreating({ parent: null, kinds: ["field"], fieldOptions: true })}
        className="mt-2 w-full rounded px-2 py-1 text-left text-sm text-[var(--muted)] hover:bg-[var(--chip)]"
      >
        + Add field
      </button>
      {symbolFor && (
        <SymbolBox
          tex={byId.get(symbolFor.id)?.symbol ?? ""}
          anchor={symbolFor.anchor}
          onSave={(tex) => void saveSymbol(symbolFor.id, tex)}
          onCancel={() => setSymbolFor(null)}
        />
      )}
      {looksAt && looks?.what === "colour" && (
        <ColourBox
          colour={toHex(fieldColour(looksAt.colour, tree.indexOf(looksAt), theme))}
          chosen={!!looksAt.colour}
          anchor={looks.anchor}
          onPick={(c) => pickColour(looksAt.id, c)}
          onClose={closeLooks}
        />
      )}
      {looksAt && looks?.what === "font" && (
        <FontBox value={readFont(looksAt.font)} anchor={looks.anchor} onPick={(font) => void saveField(looksAt.id, { font })} onClose={closeLooks} />
      )}
      {deleting && <DeleteDialog id={deleting.id} onCancel={() => setDeleting(null)} onDeleted={() => deleted(deleting)} />}
      {asking && (
        <ConvertDialog
          change={asking.change}
          onCancel={() => setAsking(null)}
          onConfirm={() => {
            commit(asking.drop);
            setAsking(null);
          }}
        />
      )}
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

/** The row's name as a text box: Enter or leaving saves, Escape cancels. */
function RenameInput({ title, onDone }: { title: string; onDone: (title: string | null) => void }) {
  const [draft, setDraft] = useState(title);
  const done = useRef(false);
  const finish = (t: string | null) => {
    if (done.current) return;
    done.current = true;
    onDone(t);
  };
  return (
    <input
      autoFocus
      aria-label={`Rename ${title}`}
      value={draft}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") finish(draft);
        else if (e.key === "Escape") finish(null);
      }}
      onBlur={() => finish(draft)}
      className="min-w-0 flex-1 rounded border border-[var(--accent)] bg-[var(--chip)] px-1 text-sm text-[var(--ink)] outline-none"
    />
  );
}
