"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { moveAction, placeAction, renameNodeAction, updateNodeAction } from "@/app/actions";
import type { Move } from "@/lib/moves";
import { kindOf, type ParticleKind } from "@/lib/particles";
import { dropRefusal, kindAfterDrop } from "@/lib/placing";
import { startMove } from "@/lib/pending-moves";
import { oneAtATime } from "@/lib/reorder";
import { fieldColour, readFont } from "@/lib/theme";
import type { GraphNode } from "@/lib/types";
import { ConvertDialog, type Conversion } from "./ConvertDialog";
import { CreateParticleBox, type CreateParent } from "./CreateParticleBox";
import { DeleteDialog } from "./DeleteDialog";
import { DragLift, hideDragImage, useBlankDragImage, type Lifted } from "./DragLift";
import { ColourBox, FontBox } from "./FieldBox";
import { foldAway, glideRows, rowTops, still } from "./motion";
import { MoveBox } from "./MoveBox";
import { ParticleGlyph } from "./ParticleGlyph";
import { RowMenu, type RowAction } from "./RowMenu";
import { SymbolBox } from "./SymbolBox";
import { useTheme } from "./use-theme";
import { Going } from "./Onward";
import { readParticles, refreshParticles } from "./particles-store";
import { SidebarToggle } from "./SidebarToggle";
import { ancestorIds, buildTree, siblingsOf, type TreeItem } from "./sidebar-tree";
import { pushUndo, showNote } from "./UndoHost";

type Zone = "before" | "after" | "inside";
type Over = { id: string; zone: Zone };
type FieldPatch = Parameters<typeof updateNodeAction>[1] & Pick<GraphNode, "colour" | "font" | "hidden">;
/** A colour input needs #rrggbb; palette colours may be written otherwise. */
const toHex = (c: string) => (/^#[0-9a-fA-F]{6}$/.test(c) ? c : "#888888");
type Drop = { id: string; parentId: string; beforeId: string | null; expect: ParticleKind };

export const TREE_CHANGED = "gauge:tree-changed";
/** A particle's symbol was set: { id, tex }. */
export const SYMBOL_CHANGED = "gauge:symbol-changed";
/** Ask for a particle's ⋯ menu from outside the sidebar (the one on its page). */
export const OPEN_MENU = "gauge:open-menu";
export type OpenMenu = { id: string; anchor: DOMRect; rename?: () => void };
const OPEN_KEY = "gauge:sidebar-open";

/** What was left open, or null the first time, when every field is. */
function readOpen(): Set<string> | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = localStorage.getItem(OPEN_KEY);
    return saved ? new Set(JSON.parse(saved)) : null;
  } catch {
    return null;
  }
}

/** What is open before the reader has opened anything: a few fields show what they hold; many show only their names. */
const startOpen = (nodes: GraphNode[]) => {
  const fields = nodes.filter((n) => n.level === "field").map((n) => n.id);
  return fields.length > 6 ? [] : fields;
};

/** The particle tree: fields are folders of hadrons and leptons; hadrons hold quarks; neutrinos sit under quarks and leptons. */
export function Sidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const currentId = pathname.startsWith("/node/") ? pathname.split("/")[2] : null;
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [open, setOpen] = useState<Set<string> | null>(readOpen);
  const [version, setVersion] = useState(0);
  const [creating, setCreating] = useState<{ parent: CreateParent | null; kinds: ParticleKind[]; fieldOptions?: boolean } | null>(null);
  const theme = useTheme();
  // Dragging one of a field's hadrons or leptons: which one, and the row it would land before.
  const saves = useRef(oneAtATime());
  const [saving, setSaving] = useState(0);
  // Dragging a particle: which one, and the row and part of it it would land on.
  const [lifted, setLifted] = useState<Lifted | null>(null);
  const drag = lifted?.id ?? null;
  const [over, setOver] = useState<Over | null>(null);
  // Dropped and being saved: it rests in the gap that opened for it until the list has it there.
  const [landed, setLanded] = useState<{ item: Lifted; at: Over } | null>(null);
  useBlankDragImage();
  const side = useRef<HTMLElement>(null);
  const before = useRef<Map<string, number> | null>(null);
  const [asking, setAsking] = useState<{ drop: Drop; change: Conversion } | null>(null);
  // The ⋯ menu (a row's, or the page's), the rename box and the symbol box: which particle, and where on screen.
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const [moving, setMoving] = useState<{ id: string; move: "confine" | "tunnel"; anchor: DOMRect } | null>(null);
  const closeMoving = useCallback(() => setMoving(null), []);
  const [renaming, setRenaming] = useState<string | null>(null);
  // A field's colour or font box, from its ⋯ menu.
  const [looks, setLooks] = useState<{ id: string; what: "colour" | "font"; anchor: DOMRect } | null>(null);
  const closeLooks = useCallback(() => setLooks(null), []);
  const colourTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [deleting, setDeleting] = useState<GraphNode | null>(null);
  const [symbolFor, setSymbolFor] = useState<{ id: string; anchor: DOMRect } | null>(null);

  const load = () => setVersion((v) => v + 1);

  // What this browser remembers is there before the first paint; the list itself follows.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the server has no list to draw, so this can only happen here
  useLayoutEffect(() => setNodes(readParticles()), []);

  useEffect(() => {
    let cancelled = false;
    refreshParticles().then((res) => {
      if (cancelled) return;
      if (res.ok) {
        before.current = rowTops(side.current);
        const rest = side.current?.querySelector<HTMLElement>("[data-resting]");
        if (rest) before.current.set(rest.dataset.resting!, rest.getBoundingClientRect().top);
        setNodes(res.data);
      }
      setLanded(null);
    });
    return () => {
      cancelled = true;
    };
  }, [version]);

  useLayoutEffect(() => {
    if (before.current) glideRows(side.current, before.current);
    before.current = null;
  }, [nodes]);

  useEffect(() => {
    window.addEventListener(TREE_CHANGED, load);
    const onMenu = (e: Event) => setMenu((e as CustomEvent<OpenMenu>).detail);
    window.addEventListener(OPEN_MENU, onMenu);
    return () => {
      window.removeEventListener(TREE_CHANGED, load);
      window.removeEventListener(OPEN_MENU, onMenu);
    };
  }, []);

  // The way to the current particle opens by itself; folding any of it holds until another note opens.
  const [shut, setShut] = useState<{ at: string | null; ids: Set<string> }>({ at: null, ids: new Set() });
  const shown = useMemo(() => {
    const way = currentId ? [currentId, ...ancestorIds(nodes, currentId)] : [];
    return new Set([...(open ?? startOpen(nodes)), ...way].filter((id) => shut.at !== (currentId ?? null) || !shut.ids.has(id)));
  }, [open, nodes, currentId, shut]);

  // The sidebar follows the reader: the note that opens is brought into sight, if it isn't already.
  const here = !!currentId && nodes.some((n) => n.id === currentId);
  useEffect(() => {
    const box = side.current;
    const row = here ? box?.querySelector<HTMLElement>(`[data-node-id="${CSS.escape(currentId!)}"]`) : null;
    if (!box || !row) return;
    const b = box.getBoundingClientRect(), r = row.getBoundingClientRect();
    if (r.top < b.top + 70 || r.bottom > b.bottom - 50) box.scrollTo({ top: box.scrollTop + r.top - b.top - box.clientHeight * 0.38, behavior: box.scrollTop && !still() ? "smooth" : "auto" });
  }, [here, currentId]);

  const toggle = (id: string) => {
    const was = shown.has(id);
    const at = currentId ?? null;
    setShut((now) => {
      const ids = new Set(now.at === at ? now.ids : []);
      if (was) ids.add(id);
      else ids.delete(id);
      return { at, ids };
    });
    const next = new Set(open ?? startOpen(nodes));
    if (was) next.delete(id);
    else next.add(id);
    localStorage.setItem(OPEN_KEY, JSON.stringify([...next]));
    setOpen(next);
  };

  function created(node: GraphNode | null, parent: CreateParent | null) {
    setCreating(null);
    if (!node) return;
    if (parent) setOpen((prev) => new Set([...(prev ?? startOpen(nodes)), parent.id]));
    load();
    router.push(`/node/${node.id}`);
  }

  const byId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const kindOfId = (id: string): ParticleKind => {
    const n = byId.get(id)!;
    return kindOf(n.level, n.parent_id ? (byId.get(n.parent_id)?.level ?? null) : null);
  };
  const inside = (id: string, of: string): boolean => id === of || ancestorIds(nodes, id).includes(of);

  /** Run a ⋯ menu action on a particle. */
  function act(item: GraphNode, a: RowAction, { anchor, rename: elsewhere }: OpenMenu) {
    setMenu(null);
    const kind = kindOfId(item.id);
    if (typeof a === "object" && "move" in a) {
      if (a.move === "confine" || a.move === "tunnel") return setMoving({ id: item.id, move: a.move, anchor });
      return makeMove(item.id, a.move);
    }
    if (typeof a === "object") return setCreating({ parent: { id: item.id, title: item.title, kind }, kinds: [a.add] });
    if (a === "rename") return elsewhere ? elsewhere() : setRenaming(item.id);
    if (a === "symbol") return setSymbolFor({ id: item.id, anchor });
    if (a === "colour" || a === "font") return setLooks({ id: item.id, what: a, anchor });
    if (a === "hide") return void saveField(item.id, { hidden: !item.hidden });
    setDeleting(item);
  }

  const rowOf = (id: string) => side.current?.querySelector<HTMLElement>(`[data-node-id="${CSS.escape(id)}"]`);

  function deleted(item: GraphNode) {
    setDeleting(null);
    // A neutrino deleted from its side peek: close that.
    if (new URLSearchParams(window.location.search).get("peek") === item.id) window.history.replaceState(null, "", pathname);
    foldAway(rowOf(item.id)?.parentElement, () => {
      setNodes((prev) => prev.filter((n) => n.id !== item.id && !ancestorIds(prev, n.id).includes(item.id)));
      load();
    });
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
    window.dispatchEvent(new CustomEvent(SYMBOL_CHANGED, { detail: { id, tex } }));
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

  /** The gap to open for a drop: below a row is the same place as above the next one. None where it already is. */
  function gapFor(item: TreeItem, zone: Zone, siblings: TreeItem[]): Over | null {
    if (zone === "inside") return { id: item.id, zone };
    const i = siblings.findIndex((x) => x.id === item.id) + (zone === "after" ? 1 : 0);
    if (siblings[i]?.id === drag || siblings[i - 1]?.id === drag) return null;
    return siblings[i] ? { id: siblings[i].id, zone: "before" } : { id: item.id, zone: "after" };
  }

  const commit = ({ id, parentId, beforeId, expect }: Drop) => saveMove(() => placeAction(id, parentId, beforeId, expect));

  /** Deconfine, Hadronize, Confine into…, Tunnel to…: change where a particle sits, in physics terms. */
  const makeMove = (id: string, move: Move, targetId?: string) => saveMove(() => moveAction(id, move, targetId));

  /** Save a move (one at a time, in order), then remember it for ⌘Z. */
  function saveMove(save: () => ReturnType<typeof placeAction>) {
    setSaving((n) => n + 1);
    const settle = startMove();
    saves
      .current(save)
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
    if (to === from) {
      const at = gapFor(item, zone, siblings);
      if (at) setLanded({ item: lifted!, at });
      commit(drop);
    }
    else setAsking({ drop, change: { title: node.title, from, to, where: byId.get(parentId)!.title } });
  }

  const renderItem = (item: TreeItem, parentLevel: GraphNode["level"] | null, colour: string, siblings: TreeItem[] = []) => {
    const isOpen = shown.has(item.id);
    const kind = kindOf(item.level, parentLevel);
    // Anything but a field can be dragged: onto a row's middle (inside it) or its edges (before or after it).
    const movable = item.level !== "field";
    const zone = over?.id === item.id ? over.zone : null;
    const gap = (where: "before" | "after") => {
      const rest = landed?.at.id === item.id && landed.at.zone === where ? landed.item : null;
      return (
        <Gap open={zone === where} rest={rest} />
      );
    };
    const hasToggle = item.children.length > 0 || kind === "field";
    return (
      <li key={item.id} style={{ "--row": colour } as React.CSSProperties}>
        {movable && gap("before")}
        <div
          className={`gauge-row group ${kind === "field" ? "font-serif text-lg font-semibold" : kind === "hadron" ? "text-[15px] font-medium" : "text-[15px]"}`}
          data-lifted={drag === item.id || landed?.item.id === item.id || undefined}
          data-here={item.id === currentId || undefined}
          data-node-id={item.id}
          data-drop={zone ?? undefined}
          data-resting={landed?.at.id === item.id && landed.at.zone === "inside" ? landed.item.id : undefined}
          draggable={movable}
          onDragStart={(e) => {
            if (!movable) return;
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", item.id);
            hideDragImage(e.dataTransfer);
            setLifted({ id: item.id, title: item.title, kind, colour, row: e.currentTarget.getBoundingClientRect(), x: e.clientX, y: e.clientY });
          }}
          onDragOver={(e) => {
            const z = zoneAt(e, item);
            const at = z && gapFor(item, z, siblings);
            if (at?.id !== over?.id || at?.zone !== over?.zone) setOver(at);
            if (z) e.preventDefault();
          }}
          onDrop={(e) => {
            const z = zoneAt(e, item);
            if (!z) return;
            e.preventDefault();
            setOver(null);
            dropOn(item, z, siblings);
            setLifted(null);
          }}
          onDragEnd={() => {
            setLifted(null);
            setOver(null);
          }}
        >
          <ParticleGlyph kind={kind} size={kind === "field" ? 18 : 15} colour={colour} />
          {renaming === item.id ? (
            <RenameInput title={item.title} onDone={(t) => void rename(item, t)} />
          ) : (
            <Link href={`/node/${item.id}`} draggable={false} className="min-w-0 flex-1 leading-snug [overflow-wrap:anywhere]">
              {item.title} <Going />
            </Link>
          )}
          <button
            type="button"
            aria-label={`More for ${item.title}`}
            aria-haspopup="menu"
            aria-expanded={menu?.id === item.id}
            onClick={(e) => setMenu({ id: item.id, anchor: e.currentTarget.getBoundingClientRect() })}
            style={{ right: hasToggle ? 28 : 6 }}
            className={`absolute h-7 rounded-full bg-[var(--menu)] px-2 font-sans text-base text-[var(--muted)] hover:text-[var(--ink)] focus-visible:opacity-100 group-hover:opacity-100 ${menu?.id === item.id ? "opacity-100" : "opacity-0"}`}
          >
            ⋯
          </button>
          {hasToggle && (
            <button
              type="button"
              aria-label={`${isOpen ? "Collapse" : "Expand"} ${item.title}`}
              aria-expanded={isOpen}
              onClick={() => toggle(item.id)}
              className="grid h-7 w-6 shrink-0 place-items-center"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke={colour} strokeWidth="1.5" aria-hidden="true" className={isOpen ? "" : "-rotate-90"}>
                <path d="M2 4 L6 8 L10 4" />
              </svg>
            </button>
          )}
        </div>
        {isOpen && item.children.length > 0 && (
          <ul className="gauge-in" data-gluon={kind === "hadron" || undefined}>
            {item.children.map((c) => renderItem(c, item.level, colour, item.children))}
          </ul>
        )}
        {isOpen && kind === "field" && item.children.length === 0 && (
          <p className="py-1 pl-9 text-sm text-[var(--muted)]">
            Empty
          </p>
        )}
        {movable && siblings.at(-1)?.id === item.id && gap("after")}
      </li>
    );
  };

  const tree = buildTree(nodes);
  const colours = new Map(tree.map((t, i) => [t.id, fieldColour(t.colour, i, theme)]));
  const fieldIdOf = (id: string) => [id, ...ancestorIds(nodes, id)].find((x) => colours.has(x)) ?? id;
  const look = (id: string) => ({ kind: kindOfId(id), colour: colours.get(fieldIdOf(id)) ?? "currentColor" });
  const menuFor = menu ? byId.get(menu.id) : undefined;
  const looksAt = looks ? tree.find((t) => t.id === looks.id) : undefined;
  return (
    <aside
      ref={side}
      className="gauge-side"
      aria-label="Particles"
      aria-busy={saving > 0}
      // Off the rows, or out of the sidebar, nothing is offered.
      onDragOver={(e) => {
        const on = (e.target as Element).closest("[data-node-id], .gauge-gap");
        if (over && on?.matches("[data-open]")) e.preventDefault();
        else if (over && !on) setOver(null);
      }}
      onDrop={(e) => {
        if (!over || !(e.target as Element).closest(".gauge-gap[data-open]")) return;
        e.preventDefault();
        const siblings = siblingsOf(tree, over.id);
        const item = siblings.find((x) => x.id === over.id);
        setOver(null);
        if (item) dropOn(item, over.zone, siblings);
        setLifted(null);
      }}
      onDragLeave={(e) => over && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node) && setOver(null)}
    >
      <div className="gauge-side-head">
        <span className="flex-1 pl-2 text-[15px] text-[var(--muted)]">Particles</span>
        <SidebarToggle className="max-md:hidden md:grid" />
      </div>
      <ul>{tree.map((t) => renderItem(t, null, colours.get(t.id)!))}</ul>
      <button
        onClick={() => setCreating({ parent: null, kinds: ["field"], fieldOptions: true })}
        className="mt-2.5 flex min-h-11 w-full items-center gap-2 rounded-full px-2 text-left hover:bg-[var(--chip)]"
      >
        <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden="true">
          <circle cx="8" cy="8" r="6.6" strokeDasharray="2 2.1" />
          <path d="M8 5 V11 M5 8 H11" />
        </svg>
        New field
      </button>
      {lifted && <DragLift item={lifted} />}
      {menu && menuFor && (
        <RowMenu
          key={menu.id}
          anchor={menu.anchor}
          kind={kindOfId(menu.id)}
          hidden={!!menuFor.hidden}
          fieldTitle={byId.get(fieldIdOf(menu.id))?.title ?? ""}
          inTitle={menuFor.parent_id ? byId.get(menuFor.parent_id)?.title : undefined}
          onPick={(a) => void act(menuFor, a, menu)}
          onClose={closeMenu}
        />
      )}
      {moving && (
        <MoveBox
          id={moving.id}
          move={moving.move}
          anchor={moving.anchor}
          onGo={(targetId) => {
            closeMoving();
            makeMove(moving.id, moving.move, targetId);
          }}
          onClose={closeMoving}
        />
      )}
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
          colour={toHex(looksAt.colour ?? fieldColour(looksAt.colour, tree.indexOf(looksAt), theme))}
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

/** The list parts here for what is dragged; dropped, it rests in the gap while it is saved. */
function Gap({ open, rest }: { open: boolean; rest: Lifted | null }) {
  return (
    <div
      className="gauge-gap"
      data-open={open || rest ? "" : undefined}
      data-resting={rest?.id}
      aria-hidden="true"
    >
      <div>
        {rest && (
          <>
            <ParticleGlyph kind={rest.kind} size={15} colour={rest.colour} />
            <span className="truncate">{rest.title}</span>
          </>
        )}
      </div>
    </div>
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
