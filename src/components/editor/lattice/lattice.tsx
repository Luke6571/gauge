"use client";

import { createReactBlockSpec } from "@blocknote/react";
import { memo, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { dayOf, FDate } from "@/lib/lattice/formula";
import { addColumn, addRow, calcFor, changeColumn, changeTable, deleteRow, duplicateRow, newTable, parseLattice, tableHasContent, type Calc, type Column, type Lattice, type Row, type Table } from "@/lib/lattice/model";
import { visibleRows } from "@/lib/lattice/query";
import { newTabTitle, openTabOf } from "../tabs";
import { Cell, type Act } from "./cells";
import { ColumnMenu, TYPE_ICON, TypeList } from "./column-menu";
import { Item, Pop } from "./pop";
import { FilterPanel, newRule, ruleCount, SortPanel } from "./rules";

type Ed = {
  getBlock: (id: string) => { props: { data?: string } } | undefined;
  updateBlock: (id: string, u: { props: { data: string } }) => void;
  removeBlocks: (ids: string[]) => void;
  uploadFile?: (file: File, blockId?: string) => Promise<string | Record<string, unknown>>;
  undo: () => unknown;
  redo: () => unknown;
};

/** Each lattice as last read, so an edit to one row leaves the others untouched (and undrawn). */
const seen = new Map<string, { data: string; lattice: Lattice | null }>();
function remember(id: string, data: string, lattice: Lattice | null) {
  if (seen.size > 50) seen.clear();
  seen.set(id, { data, lattice });
  return lattice;
}
function latticeOf(id: string, data: string): Lattice | null {
  const s = seen.get(id);
  return s?.data === data ? s.lattice : remember(id, data, parseLattice(data));
}

function LatticeView({ id, data, editor }: { id: string; data: string; editor: Ed }) {
  const lattice = latticeOf(id, data);
  if (!lattice)
    return (
      <div contentEditable={false} className="w-full rounded-md border border-[var(--border)] p-3 text-sm text-[var(--muted)]">
        This lattice can&apos;t be shown. What it holds has been kept.
      </div>
    );
  return <Tables id={id} lattice={lattice} editor={editor} />;
}

function Tables({ id, lattice, editor }: { id: string; lattice: Lattice; editor: Ed }) {
  const root = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(() => openTabOf(id, lattice.tables.length));
  const open = Math.min(at, lattice.tables.length - 1);
  const table = lattice.tables[open];

  // Always change the newest version: an upload may finish long after it began.
  const change = useMemo(
    () => (f: (l: Lattice) => Lattice) => {
      const now = editor.getBlock(id);
      const cur = now && latticeOf(id, now.props.data ?? "");
      if (!cur) return;
      const next = f(cur);
      if (next === cur) return;
      const json = JSON.stringify(next);
      remember(id, json, next);
      editor.updateBlock(id, { props: { data: json } });
    },
    [editor, id],
  );
  const tableId = table.id;
  const act = useMemo<Act>(
    () => ({
      update: (f) => change((l) => changeTable(l, tableId, f)),
      upload: async (file) => {
        const url = await editor.uploadFile?.(file, id);
        if (typeof url !== "string") throw new Error("The upload failed. Try again.");
        return url;
      },
    }),
    [change, editor, id, tableId],
  );

  const choose = (i: number) => {
    setAt(i);
    try {
      window.localStorage.setItem(`gauge:tab:${id}`, String(i));
    } catch {}
  };

  // Keys pressed here aren't the note's: copying, pasting and ⌘Z would otherwise reach the text around the lattice.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const keep = (e: Event) => e.stopPropagation();
    const names = ["copy", "cut", "paste", "dragstart", "drop"];
    names.forEach((n) => el.addEventListener(n, keep));
    return () => names.forEach((n) => el.removeEventListener(n, keep));
  }, []);
  const onKeyDown = (e: KeyboardEvent) => {
    if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z" || /^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement).tagName)) return;
    e.preventDefault();
    if (e.shiftKey) editor.redo();
    else editor.undo();
  };

  return (
    <div ref={root} data-lattice contentEditable={false} tabIndex={-1} onKeyDown={onKeyDown} className="relative w-full min-w-0 select-text outline-none">
      <TabBar lattice={lattice} open={open} choose={choose} change={change} removeAll={() => editor.removeBlocks([id])} />
      <TableView key={table.id} table={table} act={act} />
    </div>
  );
}

function TabBar({ lattice, open, choose, change, removeAll }: { lattice: Lattice; open: number; choose: (i: number) => void; change: (f: (l: Lattice) => Lattice) => void; removeAll: () => void }) {
  const [menu, setMenu] = useState<{ id: string; el: HTMLElement } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const add = () => {
    const t = newTable(newTabTitle(lattice.tables.map((x) => x.name)).replace("Tab", "Table"));
    while (lattice.tables.some((x) => x.name === t.name)) t.name = `Table ${Number(t.name.slice(6)) + 1}`;
    change((l) => ({ ...l, tables: [...l.tables, t] }));
    choose(lattice.tables.length);
    setRenaming(t.id);
  };
  const remove = (id: string) => {
    const t = lattice.tables.find((x) => x.id === id)!;
    if (tableHasContent(t) && !window.confirm(`Delete table “${t.name}” and its contents?`)) return;
    if (lattice.tables.length === 1) return removeAll();
    if (open >= lattice.tables.indexOf(t) && open > 0) choose(open - 1);
    change((l) => ({ ...l, tables: l.tables.filter((x) => x.id !== id) }));
  };
  return (
    <div role="tablist" aria-label="Tables" className="mb-1 flex min-h-8 min-w-0 flex-wrap items-center gap-1 pr-36">
      {lattice.tables.map((t, i) =>
        renaming === t.id ? (
          <input
            key={t.id}
            autoFocus
            aria-label="Table name"
            defaultValue={t.name}
            onFocus={(e) => e.currentTarget.select()}
            onKeyDown={(e) => {
              if (e.key === "Escape") e.currentTarget.value = t.name;
              if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
            }}
            onBlur={(e) => {
              const name = e.currentTarget.value.trim();
              setRenaming(null);
              if (name && name !== t.name) change((l) => changeTable(l, t.id, (x) => ({ ...x, name })));
            }}
            className="h-8 w-32 rounded-full border border-[var(--accent)] bg-[var(--chip)] px-2.5 text-[15px] text-[var(--ink)] outline-none"
          />
        ) : (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={i === open}
            title={i === open ? "Click to rename or delete" : undefined}
            onClick={(e) => (i === open ? setMenu({ id: t.id, el: e.currentTarget }) : choose(i))}
            onContextMenu={(e) => {
              e.preventDefault();
              setMenu({ id: t.id, el: e.currentTarget });
            }}
            className={`h-8 max-w-60 truncate rounded-full px-2.5 text-[15px] transition-colors ${i === open ? "bg-[color-mix(in_srgb,var(--ink)_8%,transparent)] text-[var(--ink)]" : "text-[var(--muted)] hover:bg-[var(--chip)] hover:text-[var(--ink)]"}`}
          >
            {t.name}
          </button>
        ),
      )}
      <button type="button" aria-label="Add table" onClick={add} className="flex h-7 w-7 items-center justify-center rounded-full text-lg leading-none text-[var(--muted)] hover:bg-[var(--chip)] hover:text-[var(--ink)]">
        +
      </button>
      {menu && (
        <Pop anchor={menu.el} label="Table" width={128} onClose={() => setMenu(null)}>
          <Item onPick={() => {
            setMenu(null);
            setRenaming(menu.id);
          }}>Rename</Item>
          <Item danger onPick={() => {
            setMenu(null);
            remove(menu.id);
          }}>Delete</Item>
        </Pop>
      )}
    </div>
  );
}

const GUTTER = 28;
const widthOf = (c: Column, i: number) => c.width ?? (i === 0 ? 240 : c.type === "checkbox" || c.type === "id" ? 110 : 170);

function TableView({ table, act }: { table: Table; act: Act }) {
  const { columns } = table;
  const calc = useMemo(() => calcFor({ columns }), [columns]);
  const grid = useRef<HTMLDivElement>(null);
  const [pop, setPop] = useState<"filter" | "sort" | "add" | { col: string } | { row: string; el: HTMLElement } | null>(null);
  const [filterEl, setFilterEl] = useState<HTMLElement | null>(null);
  const [sortEl, setSortEl] = useState<HTMLElement | null>(null);
  const [addEl, setAddEl] = useState<HTMLElement | null>(null);
  const [today] = useState(() => dayOf(new FDate(Date.now(), false)));
  // While a column is being resized, its width so far.
  const [drag, setDrag] = useState<{ col: string; width: number } | null>(null);

  // Rows just added stay in sight until the filter or sort changes.
  const query = JSON.stringify([table.filter, table.sorts]);
  const [added, setAdded] = useState<{ query: string; ids: ReadonlySet<string> }>({ query: "", ids: new Set() });
  const rows = useMemo(() => visibleRows(table, calc, today, added.query === query ? added.ids : undefined), [table, calc, today, added, query]);
  const stay = (id: string) => setAdded((p) => ({ query, ids: new Set([...(p.query === query ? p.ids : []), id]) }));

  // A new row's name opens as soon as it's drawn.
  const start = useRef<string | null>(null);
  useEffect(() => {
    if (!start.current) return;
    const el = grid.current?.querySelector<HTMLElement>(`[data-cell="${start.current}/${columns[0].id}"]`);
    if (!el) return;
    start.current = null;
    el.click();
  }, [rows, columns]);
  const addNew = () => {
    let id = "";
    act.update((t) => {
      const r = addRow(t);
      id = r.id;
      return r.table;
    });
    stay(id);
    start.current = id;
  };

  const close = () => {
    setPop(null);
    // Keep the keyboard here, so ⌘Z undoes what was just done.
    const r = grid.current?.closest<HTMLElement>("[data-lattice]");
    if (!document.activeElement || document.activeElement === document.body || document.activeElement.closest(".gauge-pop")) r?.focus({ preventScroll: true });
  };
  const widths = useMemo(() => columns.map((c, i) => (drag?.col === c.id ? drag.width : widthOf(c, i))), [columns, drag]);
  const resize = (c: Column, i: number) => (e: PointerEvent<HTMLElement>) => {
    e.preventDefault();
    const from = e.clientX;
    const w0 = widthOf(c, i);
    const handle = e.currentTarget;
    handle.setPointerCapture(e.pointerId);
    let w = w0;
    const onMove = (m: globalThis.PointerEvent) => {
      w = Math.round(Math.max(70, Math.min(800, w0 + m.clientX - from)));
      setDrag({ col: c.id, width: w });
    };
    const done = () => {
      handle.removeEventListener("pointermove", onMove);
      setDrag(null);
      if (w !== w0) act.update((t) => changeColumn(t, c.id, (x) => ({ ...x, width: w })));
    };
    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", done, { once: true });
    handle.addEventListener("pointercancel", done, { once: true });
  };

  const rules = ruleCount(table.filter);
  const tool = (on: boolean) => `h-7 rounded px-2 text-sm hover:bg-[var(--chip)] ${on ? "text-[var(--accent)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`;
  const hidden = table.rows.length - rows.length;
  return (
    <>
      {/* Beside the tabs, which stay put when another table opens. */}
        <div className="absolute right-0 top-0.5 flex">
          <button ref={setFilterEl} type="button" onClick={() => setPop("filter")} className={tool(rules > 0)}>Filter{rules ? ` ${rules}` : ""}</button>
          <button ref={setSortEl} type="button" onClick={() => setPop("sort")} className={tool(table.sorts.length > 0)}>Sort{table.sorts.length ? ` ${table.sorts.length}` : ""}</button>
        </div>
      <div className="overflow-x-auto pb-1">
        <div ref={grid} role="grid" aria-label={table.name} className="w-max min-w-full">
          <div role="row" className="flex border-y border-[var(--border)]">
            <div style={{ width: GUTTER }} className="shrink-0" />
            {columns.map((c, i) => (
              <Heading key={c.id} col={c} width={widths[i]} open={typeof pop === "object" && pop !== null && "col" in pop && pop.col === c.id} onOpen={() => setPop({ col: c.id })} onClose={close} onResize={resize(c, i)}>
                <ColumnMenu table={table} col={c} act={act} onClose={close} onFilter={() => {
                  act.update((t) => ({ ...t, filter: { ...t.filter, rules: [...t.filter.rules, newRule(t, calc, c.id)] } }));
                  setPop("filter");
                }} />
              </Heading>
            ))}
            <button ref={setAddEl} type="button" aria-label="Add observable" title="Add observable" onClick={() => setPop("add")} className="w-9 shrink-0 text-lg leading-none text-[var(--muted)] hover:bg-[var(--chip)] hover:text-[var(--ink)]">+</button>
          </div>
          {rows.map((r) => (
            <RowView key={r.id} row={r} columns={columns} widths={widths} calc={calc} act={act} onMenu={setPop} />
          ))}
        </div>
      </div>
      <button type="button" onClick={addNew} className="w-full rounded px-2 py-1.5 text-left text-sm text-[var(--muted)] hover:bg-[var(--chip)] hover:text-[var(--ink)]" style={{ paddingLeft: GUTTER + 8 }}>
        + New row
      </button>
      {hidden > 0 && <p className="text-xs text-[var(--muted)]" style={{ paddingLeft: GUTTER + 8 }}>{hidden} {hidden === 1 ? "row" : "rows"} hidden by the filter</p>}
      {pop === "filter" && filterEl && <Pop anchor={filterEl} label="Filter" width={360} onClose={close}><FilterPanel table={table} calc={calc} act={act} /></Pop>}
      {pop === "sort" && sortEl && <Pop anchor={sortEl} label="Sort" width={320} onClose={close}><SortPanel table={table} act={act} /></Pop>}
      {pop === "add" && addEl && (
        <Pop anchor={addEl} label="New observable" width={190} onClose={close}>
          <TypeList table={table} onPick={(type) => {
            let id = "";
            act.update((t) => {
              const a = addColumn(t, type);
              id = a.id;
              return a.table;
            });
            setPop({ col: id });
          }} />
        </Pop>
      )}
      {typeof pop === "object" && pop !== null && "row" in pop && (
        <Pop anchor={pop.el} label="Row" width={140} onClose={close}>
          <Item onPick={() => {
            act.update((t) => {
              const d = duplicateRow(t, pop.row);
              stay(d.id);
              return d.table;
            });
            close();
          }}>Duplicate</Item>
          <Item danger onPick={() => {
            act.update((t) => deleteRow(t, pop.row));
            close();
          }}>Delete</Item>
        </Pop>
      )}
    </>
  );
}

function Heading({ col, width, open, onOpen, onClose, onResize, children }: { col: Column; width: number; open: boolean; onOpen: () => void; onClose: () => void; onResize: (e: PointerEvent<HTMLElement>) => void; children: React.ReactNode }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (open) el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [open, el]);
  return (
    <div ref={setEl} role="columnheader" style={{ width }} className="relative shrink-0 border-r border-[var(--border)]">
      <button type="button" onClick={onOpen} className="flex h-9 w-full items-center gap-1.5 px-2 text-left text-sm text-[var(--muted)] hover:bg-[var(--chip)]">
        <span aria-hidden className="shrink-0 text-xs opacity-70">{TYPE_ICON[col.type]}</span>
        <span className="truncate">{col.name}</span>
      </button>
      <div aria-hidden onPointerDown={onResize} className="absolute -right-1 top-0 z-10 h-full w-2 cursor-col-resize touch-none hover:bg-[var(--accent)]/40" />
      {open && el && <Pop anchor={el} label={`Column ${col.name}`} width={col.type === "status" ? 380 : 290} onClose={onClose}>{children}</Pop>}
    </div>
  );
}

const RowView = memo(function RowView({ row, columns, widths, calc, act, onMenu }: { row: Row; columns: Column[]; widths: number[]; calc: Calc; act: Act; onMenu: (m: { row: string; el: HTMLElement }) => void }) {
  return (
    <div role="row" className="group flex border-b border-[var(--border)]">
      <div style={{ width: GUTTER }} className="shrink-0">
        <button type="button" aria-label="Row menu" tabIndex={-1} onClick={(e) => onMenu({ row: row.id, el: e.currentTarget })} className="h-9 w-full text-[var(--muted)] opacity-0 hover:text-[var(--ink)] focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
          ⋮
        </button>
      </div>
      {columns.map((c, i) => (
        <Cell key={`${c.id}/${c.type}`} col={c} row={row} calc={calc} act={act} width={widths[i]} />
      ))}
    </div>
  );
});

/** A lattice: tables kept in the note itself, so they save, undo and copy with it. */
export const LatticeBlock = createReactBlockSpec(
  { type: "lattice", propSchema: { data: { default: "" } }, content: "none" },
  {
    // Not selectable: a click in a cell would otherwise select the whole block.
    meta: { selectable: false },
    render: ({ block, editor }) => <LatticeView id={block.id} data={block.props.data} editor={editor as unknown as Ed} />,
  },
);
