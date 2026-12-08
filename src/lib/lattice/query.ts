/** Which of a table's rows show, and in what order. */
import { dayOf, FDate, showValue, type Value } from "./formula";
import { cellOf, isGroup, optionsIn, type Calc, type Column, type Row, type Rule, type Table } from "./model";

/** Columns that are filtered the same way. */
export type RuleKind = "text" | "number" | "id" | "one" | "many" | "date" | "checkbox" | "files";
const EMPTY = { empty: "is empty", filled: "is not empty" };
export const OPS: Record<RuleKind, Record<string, string>> = {
  text: { contains: "contains", lacks: "doesn't contain", is: "is", not: "is not", starts: "starts with", ends: "ends with", ...EMPTY },
  number: { eq: "=", ne: "≠", gt: ">", ge: "≥", lt: "<", le: "≤", ...EMPTY },
  id: { eq: "=", ne: "≠", gt: ">", ge: "≥", lt: "<", le: "≤" },
  one: { is: "is", not: "is not", ...EMPTY },
  many: { contains: "contains", lacks: "doesn't contain", ...EMPTY },
  date: { is: "is", before: "is before", after: "is after", between: "is between", today: "is today", past: "is in the past week", next: "is in the next week", ...EMPTY },
  checkbox: { yes: "is ticked", no: "is not ticked" },
  files: EMPTY,
};
/** Rules that need nothing filled in. */
export const NO_VALUE = new Set(["empty", "filled", "today", "past", "next", "yes", "no"]);

export function ruleKind(col: Column, table: Table, calc: Calc): RuleKind {
  switch (col.type) {
    case "number":
    case "id":
    case "date":
    case "checkbox":
    case "files":
      return col.type;
    case "select":
    case "status":
      return "one";
    case "multi":
    case "person":
      return "many";
    case "formula":
      // A formula is filtered by what it gives.
      for (const r of table.rows) {
        const v = calc.value(col, r);
        if (v === null || v instanceof Error) continue;
        return typeof v === "number" ? "number" : typeof v === "boolean" ? "checkbox" : v instanceof FDate ? "date" : "text";
      }
      return "text";
    default:
      return "text";
  }
}

function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  return dayOf(new FDate(new Date(y, m - 1, d + n).getTime(), false));
}

/** Whether a row passes a rule; null for a rule not filled in yet, which is left out. */
function passes(rule: Rule, row: Row, col: Column, kind: RuleKind, calc: Calc, today: string): boolean | null {
  const { op } = rule;
  if (!Object.hasOwn(OPS[kind], op)) return null;
  const got = calc.value(col, row);
  const v: Value = got instanceof Error ? null : got;
  const none = v === null || v === "" || (Array.isArray(v) && !v.length);
  if (op === "empty") return none;
  if (op === "filled") return !none;
  if (kind === "checkbox") return (v === true) === (op === "yes");
  const list = Array.isArray(rule.value) ? rule.value : [];
  const one = typeof rule.value === "string" ? rule.value.trim() : "";
  if (kind === "one" || kind === "many") {
    if (!list.length) return null;
    const hit = optionsIn(col, row).some((o) => list.includes(o.id));
    return op === "is" || op === "contains" ? hit : !hit;
  }
  if (kind === "date") {
    const day = v instanceof FDate ? dayOf(v) : null;
    if (op === "today") return day === today;
    if (op === "past") return day !== null && day >= addDays(today, -7) && day <= today;
    if (op === "next") return day !== null && day >= today && day <= addDays(today, 7);
    if (op === "between") {
      const [a, b] = list;
      if (!a && !b) return null;
      return day !== null && (!a || day >= a) && (!b || day <= b);
    }
    if (!one) return null;
    return day !== null && (op === "is" ? day === one : op === "before" ? day < one : day > one);
  }
  if (!one) return null;
  if (kind === "number" || kind === "id") {
    const want = Number(one.replace(/^.*-(?=\d+$)/, kind === "id" ? "" : "$&"));
    if (Number.isNaN(want)) return null;
    const n = kind === "id" ? row.n : typeof v === "number" ? v : null;
    if (n === null) return op === "ne";
    return op === "eq" ? n === want : op === "ne" ? n !== want : op === "gt" ? n > want : op === "ge" ? n >= want : op === "lt" ? n < want : n <= want;
  }
  const s = showValue(v).toLowerCase();
  const w = one.toLowerCase();
  if (op === "is") return s.trim() === w;
  if (op === "not") return s.trim() !== w;
  if (op === "contains") return s.includes(w);
  if (op === "lacks") return !s.includes(w);
  return op === "starts" ? s.startsWith(w) : s.trimEnd().endsWith(w);
}

/** A value to sort by: lists of option positions, numbers, or text. */
function sortKey(col: Column, row: Row, calc: Calc): number | string | number[] | null {
  if (col.type === "id") return row.n;
  if (col.options) {
    const at = optionsIn(col, row).map((o) => col.options!.indexOf(o));
    return at.length ? at : null;
  }
  if (col.type === "checkbox") return cellOf(col, row) ? 1 : 0;
  const v = calc.value(col, row);
  if (v === null || v instanceof Error || v === "") return null;
  if (v instanceof FDate) return v.ms;
  if (typeof v === "boolean") return v ? 1 : 0;
  return typeof v === "number" ? v : showValue(v);
}
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
function compare(a: number | string | number[], b: number | string | number[]): number {
  if (Array.isArray(a) && Array.isArray(b)) {
    for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
    return a.length - b.length;
  }
  if (typeof a === "number" && typeof b === "number") return a - b;
  return collator.compare(String(a), String(b));
}

/** The rows to show. `keep` are rows just added: they stay, at the end, until they've been filled in. */
export function visibleRows(table: Table, calc: Calc, today: string, keep: ReadonlySet<string> = new Set()): Row[] {
  const cols = new Map(table.columns.map((c) => [c.id, c]));
  const kinds = new Map<string, RuleKind>();
  const test = (rule: Rule, row: Row): boolean | null => {
    const col = cols.get(rule.col);
    if (!col) return null;
    if (!kinds.has(col.id)) kinds.set(col.id, ruleKind(col, table, calc));
    return passes(rule, row, col, kinds.get(col.id)!, calc, today);
  };
  const joined = (join: "and" | "or", results: (boolean | null)[]): boolean | null => {
    const r = results.filter((x) => x !== null);
    return r.length === 0 ? null : join === "or" ? r.includes(true) : !r.includes(false);
  };
  const ok = (row: Row) => joined(table.filter.join, table.filter.rules.map((r) => (isGroup(r) ? joined(r.join, r.rules.map((x) => test(x, row))) : test(r, row)))) ?? true;

  const rest = table.rows.filter((r) => !keep.has(r.id) && ok(r));
  const sorts = table.sorts.flatMap((s) => (cols.has(s.col) ? { col: cols.get(s.col)!, desc: !!s.desc } : []));
  if (sorts.length) {
    const keyed = rest.map((row) => ({ row, keys: sorts.map((s) => sortKey(s.col, row, calc)) }));
    keyed.sort((x, y) => {
      for (let i = 0; i < sorts.length; i++) {
        const a = x.keys[i];
        const b = y.keys[i];
        if (a === null && b === null) continue;
        if (a === null) return 1; // empty cells last, either way round
        if (b === null) return -1;
        const c = compare(a, b);
        if (c) return sorts[i].desc ? -c : c;
      }
      return 0;
    });
    return [...keyed.map((k) => k.row), ...table.rows.filter((r) => keep.has(r.id))];
  }
  const shown = new Set(rest);
  return table.rows.filter((r) => keep.has(r.id) || shown.has(r));
}
