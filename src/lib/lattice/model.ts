/** A lattice: tables kept inside a note, as tabs. Everything is tied together by ids, so anything can be renamed. */
import { FDate, FormulaError, parseDate, run, showDate, showNumber, showValue, type Value } from "./formula";

export const COLUMN_TYPES = {
  text: "Text",
  number: "Number",
  select: "Select",
  multi: "Multi-select",
  status: "Status",
  date: "Date",
  person: "Person",
  files: "Files & media",
  checkbox: "Checkbox",
  url: "URL",
  email: "Email",
  formula: "Formula",
  id: "ID",
} as const;
export type ColumnType = keyof typeof COLUMN_TYPES;

export const COLOURS = { grey: "#8a8f98", brown: "#a5754f", orange: "#e8833a", yellow: "#d6a520", green: "#3fa66b", blue: "#4f8fe0", purple: "#9a78dd", pink: "#d96aa5", red: "#e05a5a" } as const;
export type Colour = keyof typeof COLOURS;
export const GROUPS = { todo: "To-do", doing: "In progress", done: "Complete" } as const;
export type Group = keyof typeof GROUPS;
export const NUMBER_FORMATS = { plain: "Plain", comma: "With commas", percent: "Percent" } as const;

export type Option = { id: string; name: string; colour: Colour; group?: Group };
export type Column = { id: string; name: string; type: ColumnType; width?: number; options?: Option[]; format?: keyof typeof NUMBER_FORMATS; formula?: string; prefix?: string };
export type DateCell = { start: string; end?: string };
export type FileCell = { name: string; url: string };
export type Cell = string | number | boolean | string[] | DateCell | FileCell[];
/** `n` is the row's ID: given once, never reused. */
export type Row = { id: string; n: number; cells: Record<string, Cell> };
export type Sort = { col: string; desc?: boolean };
export type Rule = { id: string; col: string; op: string; value?: string | string[] };
export type RuleGroup = { id: string; join: "and" | "or"; rules: Rule[] };
export type Filter = { join: "and" | "or"; rules: (Rule | RuleGroup)[] };
/** The first column is the Name: it can be renamed, but not removed or given another type. */
export type Table = { id: string; name: string; columns: Column[]; rows: Row[]; nextN: number; sorts: Sort[]; filter: Filter };
export type Lattice = { v: 1; tables: Table[] };

export const hasOptions = (t: ColumnType) => t === "select" || t === "multi" || t === "status" || t === "person";
export const isGroup = (r: Rule | RuleGroup): r is RuleGroup => "rules" in r;

// ── making ─────────────────────────────────────────────────────────────────
export function newId(): string {
  const a = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(a, (b) => "abcdefghijklmnopqrstuvwxyz234567"[b & 31]).join("");
}
/** `base`, or "base 2", "base 3"… if that's taken. */
export function freeName(base: string, taken: string[]): string {
  const used = new Set(taken.map((t) => t.toLowerCase()));
  let name = base;
  for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} ${n}`;
  return name;
}
export const newRow = (n: number): Row => ({ id: newId(), n, cells: {} });
export function newTable(name: string): Table {
  return { id: newId(), name, columns: [{ id: newId(), name: "Name", type: "text" }], rows: [newRow(1)], nextN: 2, sorts: [], filter: { join: "and", rules: [] } };
}
export const newLattice = (): Lattice => ({ v: 1, tables: [newTable("Table 1")] });
export function newOption(name: string, existing: Option[], group?: Group): Option {
  const colours = Object.keys(COLOURS) as Colour[];
  return { id: newId(), name, colour: colours[(existing.length + 4) % colours.length], ...(group ? { group } : {}) };
}
function statusOptions(): Option[] {
  return [
    { id: newId(), name: "Not started", colour: "grey", group: "todo" },
    { id: newId(), name: "In progress", colour: "blue", group: "doing" },
    { id: newId(), name: "Done", colour: "green", group: "done" },
  ];
}
/** What a column needs for its type, and nothing left from another. */
function settingsFor(c: Column, type: ColumnType): Column {
  const { id, name, width } = c;
  const out: Column = { id, name, type, ...(width ? { width } : {}) };
  if (type === "status") out.options = c.options?.length ? c.options.map((o) => ({ ...o, group: o.group ?? "todo" })) : statusOptions();
  else if (hasOptions(type)) out.options = c.options ?? [];
  if (type === "formula") out.formula = "";
  if (type === "id") out.prefix = "";
  return out;
}

// ── reading what was saved ─────────────────────────────────────────────────
type Obj = Record<string, unknown>;
const obj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
const strs = (x: unknown): x is string[] => Array.isArray(x) && x.every((s) => typeof s === "string");
const goodOption = (o: unknown) => obj(o) && typeof o.id === "string" && typeof o.name === "string" && Object.hasOwn(COLOURS, String(o.colour));
const goodColumn = (c: unknown) =>
  obj(c) && typeof c.id === "string" && typeof c.name === "string" && Object.hasOwn(COLUMN_TYPES, String(c.type)) &&
  (c.options === undefined ? !hasOptions(c.type as ColumnType) : Array.isArray(c.options) && c.options.every(goodOption)) &&
  (c.formula === undefined || typeof c.formula === "string") && (c.prefix === undefined || typeof c.prefix === "string") && (c.width === undefined || typeof c.width === "number");
const goodRow = (r: unknown) => obj(r) && typeof r.id === "string" && typeof r.n === "number" && obj(r.cells);
const goodRule = (r: unknown) => obj(r) && typeof r.col === "string" && typeof r.op === "string" && (r.value === undefined || typeof r.value === "string" || strs(r.value));
const goodFilter = (f: unknown) => obj(f) && Array.isArray(f.rules) && f.rules.every((r) => (obj(r) && Array.isArray(r.rules) ? r.rules.every(goodRule) : goodRule(r)));
const goodTable = (t: unknown) =>
  obj(t) && typeof t.id === "string" && typeof t.name === "string" && typeof t.nextN === "number" && Array.isArray(t.columns) && t.columns.length > 0 && t.columns.every(goodColumn) &&
  Array.isArray(t.rows) && t.rows.every(goodRow) && Array.isArray(t.sorts) && t.sorts.every((s) => obj(s) && typeof s.col === "string") && goodFilter(t.filter);

/** The saved lattice, or null if it is damaged (or from a newer Gauge): then it is shown as such and left alone. */
export function parseLattice(data: string): Lattice | null {
  try {
    const x: unknown = JSON.parse(data);
    return obj(x) && x.v === 1 && Array.isArray(x.tables) && x.tables.length > 0 && x.tables.every(goodTable) ? (x as unknown as Lattice) : null;
  } catch {
    return null;
  }
}

/** A cell, if it holds something that suits its column. */
export function cellOf(col: Column, row: Row): Cell | null {
  const v = row.cells[col.id];
  switch (col.type) {
    case "text":
    case "url":
    case "email":
      return typeof v === "string" && v !== "" ? v : null;
    case "number":
      return typeof v === "number" ? v : null;
    case "checkbox":
      return v === true ? true : null;
    case "select":
    case "status":
      return typeof v === "string" && col.options?.some((o) => o.id === v) ? v : null;
    case "multi":
    case "person": {
      const got = strs(v) ? v.filter((id) => col.options?.some((o) => o.id === id)) : [];
      return got.length ? got : null;
    }
    case "date":
      return obj(v) && typeof v.start === "string" && parseDate(v.start) ? (v as DateCell) : null;
    case "files":
      return Array.isArray(v) && v.length && v.every((f) => obj(f) && typeof f.url === "string" && typeof f.name === "string") ? (v as FileCell[]) : null;
    default:
      return null;
  }
}
export function optionsIn(col: Column, row: Row): Option[] {
  const v = cellOf(col, row);
  const ids = Array.isArray(v) ? (v as string[]) : typeof v === "string" ? [v] : [];
  return ids.flatMap((id) => col.options?.find((o) => o.id === id) ?? []);
}

export function showFormatted(n: number, format: Column["format"]): string {
  if (format === "comma") return n.toLocaleString("en-US", { maximumFractionDigits: 10 });
  return format === "percent" ? `${showNumber(n * 100)}%` : showNumber(n);
}
/** What someone typed as a number ("1,200", "5%"); null if it isn't one. */
export function readNumber(s: string): number | null {
  const m = /^([-+]?(?:\d[\d,]*\.?\d*|\.\d+)(?:e[-+]?\d+)?)\s*(%?)$/i.exec(s.trim());
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ""));
  return Number.isFinite(n) ? (m[2] ? Number((n / 100).toPrecision(12)) : n) : null;
}
/** Where a link may lead; undefined for anything that isn't a web or mail address. */
export function safeHref(s: string, type: "url" | "email" = "url"): string | undefined {
  const t = s.trim();
  if (type === "email") return /^[^\s@?&]+@[^\s@?&]+$/.test(t) ? `mailto:${t}` : undefined;
  if (/^\/api\/files\/[0-9a-f-]{36}$/.test(t)) return t;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(t) ? t : `https://${t}`);
    if (u.protocol === "mailto:") return u.href;
    return (u.protocol === "https:" || u.protocol === "http:") && (u.hostname.includes(".") || u.hostname === "localhost") ? u.href : undefined;
  } catch {
    return undefined;
  }
}

// ── values ─────────────────────────────────────────────────────────────────
export type Calc = {
  /** A cell's value; a formula that can't be worked out gives an Error. */
  value: (col: Column, row: Row) => Value | Error;
  text: (col: Column, row: Row) => string;
};
/** Works out a table's cells, each formula once per row. */
export function calcFor(table: Pick<Table, "columns">, now = new Date()): Calc {
  const done = new WeakMap<Row, Map<string, Value | Error>>();
  const busy = new Set<string>();
  const byId = new Map(table.columns.map((c) => [c.id, c]));
  const value = (col: Column, row: Row): Value | Error => {
    if (col.type === "formula") {
      const known = done.get(row)?.get(col.id);
      if (known !== undefined) return known;
      if (busy.has(col.id)) return new FormulaError("This formula uses itself");
      busy.add(col.id);
      let out: Value | Error;
      try {
        out = run(
          col.formula ?? "",
          (id) => {
            const c = byId.get(id);
            if (!c) throw new FormulaError("A column this uses was deleted");
            const v = value(c, row);
            if (v instanceof Error) throw v;
            return v;
          },
          now,
        );
      } catch (e) {
        out = e instanceof FormulaError ? e : new FormulaError("This formula can't be worked out");
      } finally {
        busy.delete(col.id);
      }
      // Only whole answers are kept: one reached halfway round a loop depends on where the loop was entered.
      if (busy.size === 0) {
        if (!done.has(row)) done.set(row, new Map());
        done.get(row)!.set(col.id, out);
      }
      return out;
    }
    if (col.type === "id") return col.prefix ? `${col.prefix}-${row.n}` : row.n;
    if (col.type === "checkbox") return cellOf(col, row) === true;
    const v = cellOf(col, row);
    if (v === null) return null;
    if (col.type === "select" || col.type === "status") return optionsIn(col, row)[0]?.name ?? null;
    if (col.type === "multi" || col.type === "person") return optionsIn(col, row).map((o) => o.name);
    if (col.type === "files") return (v as FileCell[]).map((f) => f.name);
    if (col.type === "date") return parseDate((v as DateCell).start);
    return v as string | number;
  };
  return {
    value,
    text: (col, row) => {
      if (col.type === "date") return showDateCell(cellOf(col, row) as DateCell | null);
      const v = value(col, row);
      if (v instanceof Error) return "";
      if (col.type === "number" && typeof v === "number") return showFormatted(v, col.format);
      if (col.type === "checkbox") return v ? "Yes" : "";
      return showValue(v);
    },
  };
}
export function showDateCell(d: DateCell | null): string {
  const start = d && parseDate(d.start);
  if (!start) return "";
  const end = d.end ? parseDate(d.end) : null;
  return end ? `${showDate(start)} → ${showDate(end)}` : showDate(start);
}

// ── changing ───────────────────────────────────────────────────────────────
export const changeTable = (l: Lattice, id: string, f: (t: Table) => Table): Lattice => ({ ...l, tables: l.tables.map((t) => (t.id === id ? f(t) : t)) });

export function setCell(t: Table, rowId: string, colId: string, v: Cell | null): Table {
  return {
    ...t,
    rows: t.rows.map((r) => {
      if (r.id !== rowId) return r;
      const cells = { ...r.cells };
      if (v === null || v === "" || v === false || (Array.isArray(v) && !v.length)) delete cells[colId];
      else cells[colId] = v;
      return { ...r, cells };
    }),
  };
}
export const changeColumn = (t: Table, id: string, f: (c: Column) => Column): Table => ({ ...t, columns: t.columns.map((c) => (c.id === id ? f(c) : c)) });

export function addColumn(t: Table, type: ColumnType): { table: Table; id: string } {
  const c = settingsFor({ id: newId(), name: freeName(COLUMN_TYPES[type], t.columns.map((x) => x.name)), type }, type);
  return { table: { ...t, columns: [...t.columns, c] }, id: c.id };
}
export function renameColumn(t: Table, id: string, name: string): Table {
  const n = name.trim();
  return n ? changeColumn(t, id, (c) => ({ ...c, name: freeName(n, t.columns.filter((x) => x.id !== id).map((x) => x.name)) })) : t;
}
/** Move a column; the Name stays first. */
export function moveColumn(t: Table, id: string, by: 1 | -1): Table {
  const at = t.columns.findIndex((c) => c.id === id);
  const to = at + by;
  if (at < 1 || to < 1 || to >= t.columns.length) return t;
  const columns = [...t.columns];
  [columns[at], columns[to]] = [columns[to], columns[at]];
  return { ...t, columns };
}
function mapRules(f: Filter, each: (r: Rule) => Rule | null): Filter {
  const rules = f.rules.flatMap((r): (Rule | RuleGroup)[] => {
    if (!isGroup(r)) {
      const kept = each(r);
      return kept ? [kept] : [];
    }
    const inner = r.rules.flatMap((x) => each(x) ?? []);
    return inner.length ? [{ ...r, rules: inner }] : [];
  });
  return { ...f, rules };
}
export function deleteColumn(t: Table, id: string): Table {
  if (t.columns[0]?.id === id) return t;
  return {
    ...t,
    columns: t.columns.filter((c) => c.id !== id),
    rows: t.rows.map((r) => setCellIn(r, id, undefined)),
    sorts: t.sorts.filter((s) => s.col !== id),
    filter: mapRules(t.filter, (r) => (r.col === id ? null : r)),
  };
}
function setCellIn(r: Row, colId: string, v: Cell | undefined): Row {
  const cells = { ...r.cells };
  if (v === undefined) delete cells[colId];
  else cells[colId] = v;
  return { ...r, cells };
}
export function deleteOption(t: Table, colId: string, optId: string): Table {
  const out = changeColumn(t, colId, (c) => ({ ...c, options: c.options?.filter((o) => o.id !== optId) }));
  return {
    ...out,
    rows: out.rows.map((r) => {
      const v = r.cells[colId];
      if (v === optId) return setCellIn(r, colId, undefined);
      return strs(v) && v.includes(optId) ? setCellIn(r, colId, v.filter((x) => x !== optId)) : r;
    }),
    filter: mapRules(out.filter, (r) => (r.col === colId && Array.isArray(r.value) ? { ...r, value: r.value.filter((x) => x !== optId) } : r)),
  };
}
export function addRow(t: Table): { table: Table; id: string } {
  const r = newRow(t.nextN);
  return { table: { ...t, rows: [...t.rows, r], nextN: t.nextN + 1 }, id: r.id };
}
export function duplicateRow(t: Table, id: string): { table: Table; id: string } {
  const at = t.rows.findIndex((r) => r.id === id);
  if (at < 0) return { table: t, id };
  const r = { ...newRow(t.nextN), cells: { ...t.rows[at].cells } };
  return { table: { ...t, rows: [...t.rows.slice(0, at + 1), r, ...t.rows.slice(at + 1)], nextN: t.nextN + 1 }, id: r.id };
}
export const deleteRow = (t: Table, id: string): Table => ({ ...t, rows: t.rows.filter((r) => r.id !== id) });

/** Give a column another type, keeping what carries over. `lost` counts the cells that lose something. */
export function convertColumn(t: Table, id: string, type: ColumnType): { table: Table; lost: number } {
  const at = t.columns.findIndex((c) => c.id === id);
  const from = t.columns[at];
  if (at < 1 || from.type === type || (type === "id" && t.columns.some((c) => c.type === "id"))) return { table: t, lost: 0 };
  const calc = calcFor(t);
  const to = settingsFor(from, type);
  let lost = 0;
  const optionFor = (raw: string): string => {
    const name = raw.trim();
    const known = to.options!.find((o) => o.name.toLowerCase() === name.toLowerCase());
    if (known) return known.id;
    const made = newOption(name, to.options!, type === "status" ? "todo" : undefined);
    to.options = [...to.options!, made];
    return made.id;
  };
  const rows = t.rows.map((r) => {
    const had = calc.value(from, r);
    const own = cellOf(from, r);
    const worked = from.type === "formula" || from.type === "id";
    const shown = calc.text(from, r).trim();
    const blank = had instanceof Error || had === null || had === false || shown === "";
    const put = (v: Cell | undefined, all = true) => {
      // What a formula or ID shows can always be worked out again, so nothing of the writer's is lost.
      if ((v === undefined || !all) && !blank && !worked) lost++;
      return setCellIn(r, id, v);
    };
    if (blank) return put(undefined);
    switch (type) {
      case "text":
        return from.type === "files" ? put((own as FileCell[]).map((f) => f.url).join(", "), false) : put(shown);
      case "url":
        return from.type === "files" ? put((own as FileCell[])[0].url, (own as FileCell[]).length === 1 && !(own as FileCell[])[0].url.startsWith("/api/")) : put(shown);
      case "email":
        return from.type === "files" ? put(undefined) : put(shown);
      case "number": {
        const n = typeof had === "number" ? had : had === true ? 1 : typeof had === "string" ? readNumber(had) : null;
        return put(n ?? undefined);
      }
      case "select":
      case "status":
      case "multi":
      case "person": {
        if (from.type === "files") return put(undefined);
        const ids = hasOptions(from.type) ? optionsIn(from, r).map((o) => o.id) : [...new Set((type === "multi" || type === "person" ? shown.split(",") : [shown]).filter((s) => s.trim()).map(optionFor))];
        return type === "multi" || type === "person" ? put(ids) : put(ids[0], ids.length === 1);
      }
      case "date": {
        if (had instanceof FDate) {
          const d = new Date(had.ms - new Date(had.ms).getTimezoneOffset() * 60_000).toISOString();
          return put({ start: had.time ? d.slice(0, 16) : d.slice(0, 10) });
        }
        const ok = typeof had === "string" && /^\d{4}-\d\d-\d\d(T\d\d:\d\d)?$/.test(shown) && parseDate(shown);
        return put(ok ? { start: shown } : undefined);
      }
      case "checkbox":
        if (had === true || /^(yes|true|done|x|✓|1)$/i.test(shown)) return put(true);
        return put(undefined, true);
      case "files":
        return put(from.type === "url" && safeHref(shown) ? [{ name: shown, url: shown }] : undefined);
      default:
        return put(undefined);
    }
  });
  const table = { ...t, columns: t.columns.map((c) => (c.id === id ? to : c)), rows, filter: mapRules(t.filter, (r) => (r.col === id ? null : r)) };
  return { table, lost };
}

/** Whether a table holds anything (deleting it then asks first). */
export const tableHasContent = (t: Table) => t.columns.length > 1 || t.rows.some((r) => Object.keys(r.cells).length > 0);
