"use client";

import { useState } from "react";
import { FormulaError, showValue, toShown, toStored } from "@/lib/lattice/formula";
import { calcFor, changeColumn, COLOURS, COLUMN_TYPES, convertColumn, deleteColumn, deleteOption, freeName, GROUPS, hasOptions, moveColumn, newOption, NUMBER_FORMATS, renameColumn, type Colour, type Column, type ColumnType, type Group, type Option, type Table } from "@/lib/lattice/model";
import type { Act } from "./cells";
import { box, choice, DraftBox, Item, useDraft } from "./pop";

export const TYPE_ICON: Record<ColumnType, string> = { text: "Aa", number: "#", select: "◉", multi: "☰", status: "◐", date: "▦", person: "☺", files: "⎙", checkbox: "☑", url: "↗", email: "@", formula: "ƒ", id: "№" };
const ALL = Object.keys(COLUMN_TYPES) as ColumnType[];

/** The + after the last column: choose what the new one holds. */
export function TypeList({ table, onPick }: { table: Table; onPick: (t: ColumnType) => void }) {
  const hasId = table.columns.some((c) => c.type === "id");
  return (
    <>
      <p className="px-2 pb-1 text-xs text-[var(--muted)]">New observable</p>
      {ALL.map((t) => (
        <Item key={t} disabled={t === "id" && hasId} onPick={() => onPick(t)}>
          <span aria-hidden className="inline-block w-7 text-[var(--muted)]">{TYPE_ICON[t]}</span>
          {COLUMN_TYPES[t]}
        </Item>
      ))}
    </>
  );
}

/** A column's heading, opened: its name, type, settings, and what to do with it. */
export function ColumnMenu({ table, col, act, onFilter, onClose }: { table: Table; col: Column; act: Act; onFilter: () => void; onClose: () => void }) {
  const at = table.columns.indexOf(col);
  const isName = at === 0;
  const hasId = table.columns.some((c) => c.type === "id" && c.id !== col.id);
  // A type that some cells can't become waits for a second press.
  const [wanted, setWanted] = useState<ColumnType | null>(null);
  const lost = wanted ? convertColumn(table, col.id, wanted).lost : 0;
  const turnInto = (type: ColumnType) => {
    setWanted(null);
    act.update((t) => convertColumn(t, col.id, type).table);
  };
  const change = (type: ColumnType) => (convertColumn(table, col.id, type).lost ? setWanted(type) : turnInto(type));
  const sort = (desc: boolean) => {
    act.update((t) => ({ ...t, sorts: [{ col: col.id, ...(desc ? { desc } : {}) }, ...t.sorts.filter((s) => s.col !== col.id)] }));
    onClose();
  };
  const then = (f: (t: Table) => Table) => () => {
    act.update(f);
    onClose();
  };
  return (
    <div className="space-y-2">
      <DraftBox autoFocus label="Column name" initial={col.name} save={(v) => act.update((t) => renameColumn(t, col.id, v))} onEnter={onClose} className="w-full" />
      {!isName && (
        <label className="flex items-center justify-between gap-2 px-1">
          Type
          <select aria-label="Type" value={wanted ?? col.type} onChange={(e) => change(e.target.value as ColumnType)} className={choice}>
            {ALL.map((t) => (
              <option key={t} value={t} disabled={t === "id" && hasId}>{COLUMN_TYPES[t]}</option>
            ))}
          </select>
        </label>
      )}
      {wanted && (
        <div role="alert" className="space-y-2 rounded-xl bg-[var(--chip)] p-3">
          <p>
            {lost} {lost === 1 ? "cell" : "cells"} can’t become {COLUMN_TYPES[wanted]} and will be emptied.
          </p>
          <div className="flex gap-1">
            <button type="button" className="gauge-do gauge-danger" onClick={() => turnInto(wanted)}>Sure? Change</button>
            <button type="button" className="gauge-skip" onClick={() => setWanted(null)}>Keep as it is</button>
          </div>
        </div>
      )}
      <Settings key={col.type} table={table} col={col} act={act} />
      <div className="border-t border-[var(--border)] pt-1">
        <Item onPick={() => sort(false)}>Sort ascending</Item>
        <Item onPick={() => sort(true)}>Sort descending</Item>
        <Item onPick={onFilter}>Filter</Item>
        {!isName && (
          <>
            <Item disabled={at < 2} onPick={then((t) => moveColumn(t, col.id, -1))}>Move left</Item>
            <Item disabled={at === table.columns.length - 1} onPick={then((t) => moveColumn(t, col.id, 1))}>Move right</Item>
            <Item danger onPick={then((t) => deleteColumn(t, col.id))}>Delete</Item>
          </>
        )}
      </div>
    </div>
  );
}

function Settings({ table, col, act }: { table: Table; col: Column; act: Act }) {
  const change = (f: (c: Column) => Column) => act.update((t) => changeColumn(t, col.id, f));
  if (col.type === "number")
    return (
      <label className="flex items-center justify-between gap-2 px-1">
        Show as
        <select value={col.format ?? "plain"} onChange={(e) => change((c) => ({ ...c, format: e.target.value as keyof typeof NUMBER_FORMATS }))} className={choice}>
          {Object.entries(NUMBER_FORMATS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
    );
  if (col.type === "id")
    return (
      <label className="flex items-center justify-between gap-2 px-1">
        Prefix
        <DraftBox label="Prefix" placeholder="e.g. PZ" initial={col.prefix ?? ""} save={(v) => change((c) => ({ ...c, prefix: v.trim().slice(0, 12) }))} className="w-28" />
      </label>
    );
  if (col.type === "formula") return <FormulaBox table={table} col={col} act={act} />;
  return hasOptions(col.type) ? <Options col={col} act={act} /> : null;
}

function FormulaBox({ table, col, act }: { table: Table; col: Column; act: Act }) {
  const d = useDraft(toShown(col.formula ?? "", table.columns), (v) => act.update((t) => changeColumn(t, col.id, (c) => ({ ...c, formula: toStored(v, t.columns) }))));
  const columns = table.columns.map((c) => (c.id === col.id ? { ...c, formula: toStored(d.value, table.columns) } : c));
  const row = table.rows[0] ?? { id: "", n: 1, cells: {} };
  const r = calcFor({ columns }).value(columns.find((c) => c.id === col.id)!, row);
  return (
    <div>
      <textarea aria-label="Formula" spellCheck={false} rows={3} maxLength={2000} placeholder={'e.g. Mass * 2 or if(Status == "Done", "✓", "")'} value={d.value} onChange={(e) => d.set(e.target.value)} onBlur={d.flush} className={`${box} w-full resize-y font-mono`} />
      {d.value.trim() !== "" && (
        <p aria-live="polite" className={`break-words px-1 text-xs ${r instanceof FormulaError ? "text-[var(--warn)]" : "text-[var(--muted)]"}`}>
          {r instanceof Error ? r.message : `First row: ${showValue(r) || "empty"}`}
        </p>
      )}
    </div>
  );
}

function Options({ col, act }: { col: Column; act: Act }) {
  const [name, setName] = useState("");
  const all = col.options ?? [];
  const change = (f: (o: Option[]) => Option[]) => act.update((t) => changeColumn(t, col.id, (c) => ({ ...c, options: f(c.options ?? []) })));
  const edit = (id: string, f: (o: Option) => Option) => change((list) => list.map((o) => (o.id === id ? f(o) : o)));
  const up = (id: string) => change((list) => {
    const i = list.findIndex((o) => o.id === id);
    if (i < 1) return list;
    const out = [...list];
    [out[i - 1], out[i]] = [out[i], out[i - 1]];
    return out;
  });
  const add = () => {
    const n = name.trim();
    if (!n || all.some((o) => o.name.toLowerCase() === n.toLowerCase())) return;
    change((list) => [...list, newOption(n, list, col.type === "status" ? "todo" : undefined)]);
    setName("");
  };
  const noun = col.type === "person" ? "People" : "Options";
  return (
    <div className="space-y-1">
      <p className="px-1 text-xs text-[var(--muted)]">{noun}</p>
      {all.map((o, i) => (
        <div key={o.id} className="flex items-center gap-1">
          <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ background: COLOURS[o.colour] }} />
          <DraftBox label={`Name of ${o.name}`} initial={o.name} save={(v) => v.trim() && edit(o.id, (x) => ({ ...x, name: freeName(v.trim(), all.filter((y) => y.id !== o.id).map((y) => y.name)) }))} className="w-0 flex-1" />
          <select aria-label={`Colour of ${o.name}`} value={o.colour} onChange={(e) => edit(o.id, (x) => ({ ...x, colour: e.target.value as Colour }))} className={`${choice} w-20`}>
            {Object.keys(COLOURS).map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}
          </select>
          {col.type === "status" && (
            <select aria-label={`Group of ${o.name}`} value={o.group ?? "todo"} onChange={(e) => edit(o.id, (x) => ({ ...x, group: e.target.value as Group }))} className={`${choice} w-24`}>
              {Object.entries(GROUPS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          )}
          <button type="button" aria-label={`Move ${o.name} up`} disabled={i === 0} onClick={() => up(o.id)} className="px-1 text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-30">↑</button>
          <button type="button" aria-label={`Delete ${o.name}`} onClick={() => act.update((t) => deleteOption(t, col.id, o.id))} className="px-1 text-[var(--muted)] hover:text-[var(--ink)]">×</button>
        </div>
      ))}
      <input aria-label={`Add to ${noun.toLowerCase()}`} placeholder={col.type === "person" ? "Add a name…" : "Add an option…"} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} onBlur={add} className={`${box} w-full`} />
    </div>
  );
}
