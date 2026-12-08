"use client";

import { memo, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { parseDate, showDate } from "@/lib/lattice/formula";
import { cellOf, changeColumn, COLOURS, newOption, optionsIn, readNumber, safeHref, setCell, showFormatted, type Calc, type Cell as CellValue, type Column, type DateCell, type FileCell, type Option, type Row, type Table } from "@/lib/lattice/model";
import { box, Item, Pop, useDraft } from "./pop";

/** What the parts of a table can do to it. */
export type Act = { update: (f: (t: Table) => Table) => void; upload: (file: File) => Promise<string> };

export function Chip({ option, onRemove }: { option: Option; onRemove?: () => void }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded px-1.5 text-[0.9em] leading-6" style={{ background: `color-mix(in srgb, ${COLOURS[option.colour]} 26%, transparent)` }}>
      <span className="truncate">{option.name}</span>
      {onRemove && (
        <button type="button" aria-label={`Remove ${option.name}`} onClick={onRemove} className="opacity-60 hover:opacity-100">
          ×
        </button>
      )}
    </span>
  );
}

/** Go to the cell beside this one (after the table has redrawn, as sorting may have moved it). */
function moveFrom(grid: HTMLElement | null, rowId: string, colId: string, dRow: number, dCol: number) {
  setTimeout(() => {
    const here = grid?.querySelector<HTMLElement>(`[data-cell="${rowId}/${colId}"]`);
    if (!here) return;
    let to: Element | null = here;
    if (dCol) {
      const all = [...grid!.querySelectorAll("[data-cell]")];
      to = all[all.indexOf(here) + dCol] ?? here;
    } else if (dRow) {
      const at = [...here.parentElement!.querySelectorAll("[data-cell]")].indexOf(here);
      const row = dRow > 0 ? here.parentElement!.nextElementSibling : here.parentElement!.previousElementSibling;
      to = row?.querySelectorAll("[data-cell]")[at] ?? here;
    }
    (to as HTMLElement).focus();
  });
}

const typed = (c: Column) => c.type === "text" || c.type === "number" || c.type === "url" || c.type === "email";

/** One cell: shows its value; Enter, a click or typing opens it. */
export const Cell = memo(function Cell({ col, row, calc, act, width }: { col: Column; row: Row; calc: Calc; act: Act; width: number }) {
  const [editing, setEditing] = useState<false | { start?: string }>(false);
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const set = (v: CellValue | null) => act.update((t) => setCell(t, row.id, col.id, v));
  const readOnly = col.type === "formula" || col.type === "id";
  const grid = () => el?.closest<HTMLElement>("[role=grid]") ?? null;
  const move = (dRow: number, dCol: number) => moveFrom(grid(), row.id, col.id, dRow, dCol);
  const close = () => {
    setEditing(false);
    el?.focus({ preventScroll: true });
  };
  const open = (start?: string) => {
    if (col.type === "checkbox") set(cellOf(col, row) ? null : true);
    else if (!readOnly) setEditing({ start });
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget || editing) return;
    const plain = !e.metaKey && !e.ctrlKey && !e.altKey;
    const arrows: Record<string, [number, number]> = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (plain && arrows[e.key]) move(...arrows[e.key]);
    else if (e.key === "Enter" || (e.key === " " && !typed(col))) open();
    else if ((e.key === "Backspace" || e.key === "Delete") && !readOnly) set(null);
    else if (plain && e.key.length === 1 && typed(col)) open(e.key);
    else return;
    e.preventDefault();
  };

  return (
    <div
      ref={setEl}
      role="gridcell"
      tabIndex={0}
      data-cell={`${row.id}/${col.id}`}
      aria-label={col.name}
      aria-readonly={readOnly || undefined}
      onClick={() => !editing && open()}
      onKeyDown={onKeyDown}
      style={{ width }}
      className={`relative min-h-9 shrink-0 border-r border-[var(--border)] px-2 py-1.5 text-[15px] leading-6 outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--accent)] ${readOnly ? "text-[var(--muted)]" : "cursor-pointer"}`}
    >
      {editing && typed(col) ? <TextEditor col={col} row={row} start={editing.start} set={set} onDone={(dRow, dCol, focus) => {
        setEditing(false);
        if (focus) move(dRow, dCol);
      }} /> : <Show col={col} row={row} calc={calc} set={set} />}
      {editing && !typed(col) && el && (
        <Pop anchor={el} label={col.name} width={col.type === "date" ? 250 : 260} onClose={close}>
          {col.type === "date" ? <DateEditor value={cellOf(col, row) as DateCell | null} set={set} /> : col.type === "files" ? <FilesEditor col={col} row={row} act={act} /> : <OptionEditor col={col} row={row} act={act} onClose={close} />}
        </Pop>
      )}
    </div>
  );
});

function Show({ col, row, calc, set }: { col: Column; row: Row; calc: Calc; set: (v: CellValue | null) => void }): ReactNode {
  const v = cellOf(col, row);
  switch (col.type) {
    case "checkbox":
      return <input type="checkbox" tabIndex={-1} aria-label={col.name} checked={v === true} onClick={(e) => e.stopPropagation()} onChange={(e) => set(e.target.checked)} className="h-4 w-4 align-middle accent-[var(--accent)]" />;
    case "select":
    case "multi":
    case "status":
    case "person":
      return <span className="flex flex-wrap gap-1">{optionsIn(col, row).map((o) => <Chip key={o.id} option={o} />)}</span>;
    case "url":
    case "email": {
      if (typeof v !== "string") return null;
      const href = safeHref(v, col.type);
      // Only the words are the link: the rest of the cell edits it.
      return href ? (
        <a href={href} target={col.type === "url" ? "_blank" : undefined} rel="noopener noreferrer" tabIndex={-1} onClick={(e) => e.stopPropagation()} className="break-all underline decoration-[var(--muted)] underline-offset-2" style={{ color: "inherit" }}>
          {v}
        </a>
      ) : (
        <span className="break-all">{v}</span>
      );
    }
    case "files":
      return (
        <span className="flex flex-wrap items-center gap-1">
          {((v as FileCell[] | null) ?? []).map((f, i) => {
            const href = safeHref(f.url);
            const picture = f.url.startsWith("/api/files/") && /\.(png|jpe?g|gif|webp|svg)$/i.test(f.name);
            return (
              <a key={i} href={href} target="_blank" rel="noopener noreferrer" tabIndex={-1} title={f.name} onClick={(e) => e.stopPropagation()} className="inline-block max-w-full" style={{ color: "inherit", textDecoration: "none" }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- private files, behind sign-in */}
                {picture ? <img src={f.url} alt={f.name} loading="lazy" className="h-8 max-w-24 rounded object-cover" /> : <span className="block max-w-40 truncate rounded bg-[var(--chip)] px-1.5 text-sm">{f.name}</span>}
              </a>
            );
          })}
        </span>
      );
    case "formula": {
      const r = calc.value(col, row);
      if (r instanceof Error) return <span title={r.message} className="text-sm text-[var(--warn)]">⚠ {r.message}</span>;
      if (typeof r === "boolean") return <input type="checkbox" tabIndex={-1} aria-label={col.name} checked={r} readOnly disabled className="h-4 w-4 align-middle" />;
      return <span className="whitespace-pre-wrap break-words text-[var(--ink)]">{calc.text(col, row)}</span>;
    }
    default:
      return <span className={col.type === "number" ? "block text-right tabular-nums" : "whitespace-pre-wrap break-words"}>{calc.text(col, row)}</span>;
  }
}

function TextEditor({ col, row, start, set, onDone }: { col: Column; row: Row; start?: string; set: (v: CellValue | null) => void; onDone: (dRow: number, dCol: number, focus: boolean) => void }) {
  const v = cellOf(col, row);
  const initial = typeof v === "number" ? showFormatted(v, col.format === "percent" ? "percent" : "plain") : typeof v === "string" ? v : "";
  const [first] = useState(initial);
  const d = useDraft(first, (s) => {
    if (col.type !== "number") return set(s);
    if (!s.trim()) return set(null);
    const n = readNumber(col.format === "percent" && !s.includes("%") ? `${s}%` : s);
    if (n !== null) set(n); // anything else isn't a number: the cell keeps what it had
  });
  const ref = useRef<HTMLTextAreaElement>(null);
  const begin = useRef({ start, set: d.set });
  useEffect(() => {
    const b = begin.current;
    if (b.start !== undefined) b.set(b.start);
    const el = ref.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length));
    begin.current = { ...b, start: undefined };
  }, []);
  const finish = (dRow: number, dCol: number) => {
    d.flush();
    onDone(dRow, dCol, true);
  };
  return (
    <textarea
      ref={ref}
      rows={1}
      aria-label={col.name}
      inputMode={col.type === "number" ? "decimal" : col.type === "url" ? "url" : col.type === "email" ? "email" : undefined}
      value={d.value}
      onChange={(e) => d.set(col.type === "text" ? e.target.value : e.target.value.replace(/\n/g, ""))}
      onBlur={() => {
        d.flush();
        onDone(0, 0, false);
      }}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        e.stopPropagation();
        if (e.key === "Enter" && !e.shiftKey) finish(1, 0);
        else if (e.key === "Tab") finish(0, e.shiftKey ? -1 : 1);
        else if (e.key === "Escape") {
          d.cancel();
          onDone(0, 0, true);
        } else return;
        e.preventDefault();
      }}
      className={`-mx-2 -my-1.5 block min-h-9 w-[calc(100%+16px)] resize-none overflow-hidden bg-[var(--page)] px-2 py-1.5 text-[15px] leading-6 text-[var(--ink)] caret-[var(--accent)] shadow-[inset_0_0_0_2px_var(--accent)] outline-none [field-sizing:content] ${col.type === "number" ? "text-right" : ""}`}
    />
  );
}

function OptionEditor({ col, row, act, onClose }: { col: Column; row: Row; act: Act; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const many = col.type === "multi" || col.type === "person";
  const got = optionsIn(col, row);
  const word = q.trim().toLowerCase();
  const found = (col.options ?? []).filter((o) => o.name.toLowerCase().includes(word));
  const canMake = !!word && !(col.options ?? []).some((o) => o.name.toLowerCase() === word);
  const count = found.length + (canMake ? 1 : 0);
  const noun = col.type === "person" ? "person" : "option";

  const give = (ids: string[]) => act.update((t) => setCell(t, row.id, col.id, many ? ids : (ids[0] ?? null)));
  const pick = (o: Option) => {
    const on = got.some((x) => x.id === o.id);
    if (many) give(on ? got.filter((x) => x.id !== o.id).map((x) => x.id) : [...got.map((x) => x.id), o.id]);
    else give(on ? [] : [o.id]);
    setQ("");
    if (!many) onClose();
  };
  const make = () => {
    const o = newOption(q.trim(), col.options ?? [], col.type === "status" ? "todo" : undefined);
    act.update((t) => setCell(changeColumn(t, col.id, (c) => ({ ...c, options: [...(c.options ?? []), o] })), row.id, col.id, many ? [...got.map((x) => x.id), o.id] : o.id));
    setQ("");
    if (!many) onClose();
  };

  return (
    <>
      {got.length > 0 && <div className="mb-2 flex flex-wrap gap-1">{got.map((o) => <Chip key={o.id} option={o} onRemove={() => give(got.filter((x) => x.id !== o.id).map((x) => x.id))} />)}</div>}
      <input
        autoFocus
        aria-label={`Find or add ${noun === "option" ? "an option" : "a person"}`}
        placeholder={noun === "option" ? "Find or add an option…" : "Find or add a name…"}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setAt(0);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            if (count) setAt((at + (e.key === "ArrowDown" ? 1 : -1) + count) % count);
          } else if (e.key === "Enter") {
            e.preventDefault();
            if (at < found.length) pick(found[at]);
            else if (canMake) make();
          } else if (e.key === "Backspace" && !q && got.length) give(got.slice(0, -1).map((x) => x.id));
        }}
        className={`${box} mb-1 w-full`}
      />
      <div role="listbox" aria-label={col.name} aria-multiselectable={many || undefined}>
        {found.map((o, i) => {
          const on = got.some((x) => x.id === o.id);
          return (
            <button key={o.id} type="button" role="option" aria-selected={on} onClick={() => pick(o)} onMouseEnter={() => setAt(i)} className={`flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left ${i === at ? "bg-[var(--chip)]" : ""}`}>
              <Chip option={o} />
              {on && <span aria-hidden>✓</span>}
            </button>
          );
        })}
        {canMake && (
          <button type="button" role="option" aria-selected={false} onClick={make} onMouseEnter={() => setAt(found.length)} className={`block w-full truncate rounded px-2 py-1 text-left ${at === found.length ? "bg-[var(--chip)]" : ""}`}>
            Add “{q.trim()}”
          </button>
        )}
      </div>
    </>
  );
}

function DateEditor({ value, set }: { value: DateCell | null; set: (v: CellValue | null) => void }) {
  const time = !!value && (parseDate(value.start)?.time ?? false);
  const kind = time ? "datetime-local" : "date";
  const as = (s: string, withTime: boolean) => (withTime ? `${s.slice(0, 10)}T${s.slice(11, 16) || "09:00"}` : s.slice(0, 10));
  // An end before the start follows it.
  const put = (start: string, end?: string) => set({ start, ...(end !== undefined ? { end: end < start ? start : end } : {}) });
  return (
    <div className="space-y-2">
      <input autoFocus type={kind} aria-label="Date" max={time ? "9999-12-31T23:59" : "9999-12-31"} value={value?.start ?? ""} onChange={(e) => (e.target.value ? put(e.target.value, value?.end) : set(null))} className={`${box} w-full`} />
      {value?.end !== undefined && <input type={kind} aria-label="End date" min={value.start} max={time ? "9999-12-31T23:59" : "9999-12-31"} value={value.end} onChange={(e) => e.target.value && put(value.start, e.target.value)} className={`${box} w-full`} />}
      {value && (
        <>
          <p className="px-1 text-xs text-[var(--muted)]">{showDate(parseDate(value.start)!)}{value.end && parseDate(value.end) ? ` → ${showDate(parseDate(value.end)!)}` : ""}</p>
          <label className="flex items-center gap-2 px-1">
            <input type="checkbox" checked={value.end !== undefined} onChange={(e) => put(value.start, e.target.checked ? value.start : undefined)} /> End date
          </label>
          <label className="flex items-center gap-2 px-1">
            <input type="checkbox" checked={time} onChange={(e) => put(as(value.start, e.target.checked), value.end === undefined ? undefined : as(value.end, e.target.checked))} /> Time
          </label>
          <Item onPick={() => set(null)}>Clear</Item>
        </>
      )}
    </div>
  );
}

function FilesEditor({ col, row, act }: { col: Column; row: Row; act: Act }) {
  const files = (cellOf(col, row) as FileCell[] | null) ?? [];
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [link, setLink] = useState("");
  // The upload can take a while: add to whatever the cell holds by then.
  const add = (f: FileCell) => act.update((t) => {
    const r = t.rows.find((x) => x.id === row.id);
    return r ? setCell(t, row.id, col.id, [...((cellOf(col, r) as FileCell[] | null) ?? []), f]) : t;
  });
  const upload = async (list: File[]) => {
    setBusy(true);
    setProblem("");
    try {
      for (const f of list) add({ name: f.name, url: await act.upload(f) });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "The upload failed. Try again.");
    }
    setBusy(false);
  };
  const addLink = () => {
    const href = safeHref(link);
    if (!href) return setProblem("That isn't a web address.");
    add({ name: link.trim(), url: href });
    setLink("");
    setProblem("");
  };
  return (
    <div className="space-y-2">
      {files.map((f, i) => (
        <div key={i} className="flex items-center gap-2">
          <a href={safeHref(f.url)} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate underline">
            {f.name}
          </a>
          <button type="button" aria-label={`Remove ${f.name}`} onClick={() => act.update((t) => setCell(t, row.id, col.id, files.filter((_, j) => j !== i)))} className="px-1 text-[var(--muted)] hover:text-[var(--ink)]">
            ×
          </button>
        </div>
      ))}
      <label className="block cursor-pointer rounded border border-dashed border-[var(--border)] p-2 text-center text-[var(--muted)] focus-within:border-[var(--accent)] hover:text-[var(--ink)]">
        {busy ? "Uploading…" : "Upload a picture or PDF"}
        <input type="file" multiple disabled={busy} accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml,application/pdf" className="sr-only" onChange={(e) => {
          const list = [...(e.target.files ?? [])];
          e.target.value = "";
          if (list.length) void upload(list);
        }} />
      </label>
      <div className="flex gap-1">
        <input aria-label="Link" placeholder="Or paste a link" value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addLink()} className={`${box} flex-1`} />
        <button type="button" onClick={addLink} className="rounded border border-[var(--border)] px-2">Add</button>
      </div>
      {problem && <p role="alert" className="text-[var(--warn)]">{problem}</p>}
    </div>
  );
}
