/** Lattice formulas: read into a tree and worked out step by step; never run as program code. */

/** A moment; `time` is false for a whole day. */
export class FDate {
  ms: number;
  time: boolean;
  constructor(ms: number, time: boolean) {
    this.ms = ms;
    this.time = time;
  }
}
export type Value = string | number | boolean | FDate | string[] | null;
export class FormulaError extends Error {}

const MAX_LENGTH = 2000;
const MAX_TEXT = 10_000;
const MAX_DEPTH = 60;
const fail = (m: string): never => {
  throw new FormulaError(m);
};

// ── dates ──────────────────────────────────────────────────────────────────
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const two = (n: number) => String(n).padStart(2, "0");

/** "2026-12-08" or "2026-12-08T14:30", in the reader's own time zone. */
export function parseDate(s: string): FDate | null {
  const m = /^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d))?/.exec(s);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0));
  if (d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3]) return null;
  return new FDate(d.getTime(), m[4] !== undefined);
}
export function dayOf(d: FDate): string {
  const x = new Date(d.ms);
  return `${x.getFullYear()}-${two(x.getMonth() + 1)}-${two(x.getDate())}`;
}
export function showDate(d: FDate): string {
  const x = new Date(d.ms);
  const day = `${x.getDate()} ${MONTHS[x.getMonth()].slice(0, 3)} ${x.getFullYear()}`;
  return d.time ? `${day}, ${two(x.getHours())}:${two(x.getMinutes())}` : day;
}
function formatDate(d: FDate, pattern: string): string {
  const x = new Date(d.ms);
  const parts: Record<string, string> = {
    YYYY: String(x.getFullYear()),
    MMMM: MONTHS[x.getMonth()],
    MMM: MONTHS[x.getMonth()].slice(0, 3),
    MM: two(x.getMonth() + 1),
    M: String(x.getMonth() + 1),
    DD: two(x.getDate()),
    D: String(x.getDate()),
    HH: two(x.getHours()),
    mm: two(x.getMinutes()),
  };
  return pattern.replace(/YYYY|MMMM|MMM|MM|M|DD|D|HH|mm/g, (k) => parts[k]);
}
const UNIT_MS: Record<string, number> = { minute: 60_000, hour: 3_600_000, day: 86_400_000, week: 604_800_000 };
function unitOf(v: Value): string {
  const u = str(v).toLowerCase().replace(/s$/, "");
  return ["minute", "hour", "day", "week", "month", "year"].includes(u) ? u : fail('Use "days", "weeks", "months", "years", "hours" or "minutes"');
}
function addTo(d: FDate, n: number, unit: string): FDate {
  const x = new Date(d.ms);
  if (unit === "month" || unit === "year") {
    const day = x.getDate();
    x.setDate(1);
    x.setMonth(x.getMonth() + n * (unit === "year" ? 12 : 1));
    // 31 January + 1 month is the last day of February.
    x.setDate(Math.min(day, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()));
  } else if (unit === "day" || unit === "week") x.setDate(x.getDate() + n * (unit === "week" ? 7 : 1));
  else x.setTime(x.getTime() + n * UNIT_MS[unit]);
  if (Number.isNaN(x.getTime())) fail("That date is out of range");
  return new FDate(x.getTime(), d.time || unit === "hour" || unit === "minute");
}
function between(a: FDate, b: FDate, unit: string): number {
  if (unit === "month" || unit === "year") {
    const x = new Date(a.ms);
    const y = new Date(b.ms);
    let m = (x.getFullYear() - y.getFullYear()) * 12 + x.getMonth() - y.getMonth();
    const back = addTo(b, m, "month").ms;
    if (m > 0 && back > a.ms) m--;
    if (m < 0 && back < a.ms) m++;
    return Math.trunc(unit === "year" ? m / 12 : m) + 0;
  }
  // Whole days by the calendar, so a clock change doesn't lose one.
  const shift = unit === "day" || unit === "week" ? (new Date(b.ms).getTimezoneOffset() - new Date(a.ms).getTimezoneOffset()) * 60_000 : 0;
  return Math.trunc((a.ms - b.ms + shift) / UNIT_MS[unit]) + 0;
}

// ── values ─────────────────────────────────────────────────────────────────
export const showNumber = (n: number) => String(Number(n.toPrecision(12)));
export function showValue(v: Value): string {
  if (v === null) return "";
  if (typeof v === "number") return showNumber(v);
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (v instanceof FDate) return showDate(v);
  return Array.isArray(v) ? v.join(", ") : v;
}
const isEmpty = (v: Value) => v === null || v === "" || (Array.isArray(v) && v.length === 0);
const str = (v: Value) => showValue(v);
const bool = (v: Value) => (typeof v === "boolean" ? v : typeof v === "number" ? v !== 0 : !isEmpty(v));
const date = (v: Value): FDate => (v instanceof FDate ? v : typeof v === "string" ? (parseDate(v) ?? fail("This needs a date")) : fail("This needs a date"));
const num = (v: Value): number => (typeof v === "number" ? v : typeof v === "boolean" ? Number(v) : fail("This needs a number"));
const finite = (n: number): number => (Number.isFinite(n) ? n : fail("That isn't a number"));
const text = (s: string): string => (s.length > MAX_TEXT ? fail("That text is too long") : s);
function same(a: Value, b: Value): boolean {
  if (isEmpty(a) || isEmpty(b)) return isEmpty(a) && isEmpty(b);
  if (a instanceof FDate && b instanceof FDate) return a.time && b.time ? a.ms === b.ms : dayOf(a) === dayOf(b);
  if (typeof a === "number" && typeof b === "number") return a === b;
  if (typeof a === "boolean" && typeof b === "boolean") return a === b;
  return typeof a === typeof b || Array.isArray(a) || Array.isArray(b) ? str(a) === str(b) : false;
}
function order(a: Value, b: Value): number {
  if (a instanceof FDate || b instanceof FDate) return date(a).ms - date(b).ms;
  if (typeof a === "string" && typeof b === "string") return a.localeCompare(b);
  return num(a) - num(b);
}

// ── reading ────────────────────────────────────────────────────────────────
type Token = { t: "num" | "str" | "name" | "ref" | "op" | "end"; v: string; from: number; to: number };
const WORDS = new Set(["and", "or", "not", "true", "false"]);
const NAME = /^[\p{L}_][\p{L}\p{N}_]*$/u;
const TOKEN = /\s+|(\d+(?:\.\d+)?|\.\d+)|"((?:[^"\\]|\\.)*)"|⟦([^⟧]*)⟧|([\p{L}_][\p{L}\p{N}_]*)|(==|!=|>=|<=|&&|\|\||[-+*/%^<>!?:(),])/uy;

function tokens(src: string): Token[] {
  if (src.length > MAX_LENGTH) fail("That formula is too long");
  const out: Token[] = [];
  let at = 0;
  while (at < src.length) {
    TOKEN.lastIndex = at;
    const m = TOKEN.exec(src);
    if (!m) return fail(src[at] === '"' ? 'A " is missing' : `I don't understand “${src[at]}”`);
    const to = at + m[0].length;
    const add = (t: Token["t"], v: string) => out.push({ t, v, from: at, to });
    if (m[1] !== undefined) add("num", m[1]);
    else if (m[2] !== undefined) add("str", m[2].replace(/\\(.)/g, "$1"));
    else if (m[3] !== undefined) add("ref", m[3]);
    else if (m[4] !== undefined) add("name", m[4]);
    else if (m[5] !== undefined) add("op", m[5]);
    at = to;
  }
  out.push({ t: "end", v: "", from: src.length, to: src.length });
  return out;
}

type Named = { id: string; name: string };

/** What someone typed → what is saved: column names become ids, so renaming a column can't break it. */
export function toStored(src: string, columns: Named[]): string {
  let toks: Token[];
  try {
    toks = tokens(src);
  } catch {
    return src;
  }
  const find = (n: string) => columns.find((c) => c.name === n) ?? columns.find((c) => c.name.toLowerCase() === n.toLowerCase());
  let out = "";
  let at = 0;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.t !== "name") continue;
    const called = toks[i + 1]?.v === "(" && toks[i + 1].t === "op";
    if (called && t.v === "prop" && toks[i + 2]?.t === "str" && toks[i + 3]?.v === ")") {
      const c = find(toks[i + 2].v);
      if (c) {
        out += src.slice(at, t.from) + `⟦${c.id}⟧`;
        at = toks[i + 3].to;
      }
    } else if (!called && !WORDS.has(t.v)) {
      const c = find(t.v);
      if (c) {
        out += src.slice(at, t.from) + `⟦${c.id}⟧`;
        at = t.to;
      }
    }
  }
  return out + src.slice(at);
}

/** The saved formula, with today's column names. */
export function toShown(stored: string, columns: Named[]): string {
  return stored.replace(/⟦([^⟧]*)⟧/g, (_, id) => {
    const c = columns.find((x) => x.id === id);
    if (!c) return 'prop("deleted column")';
    return NAME.test(c.name) && !WORDS.has(c.name.toLowerCase()) ? c.name : `prop("${c.name.replace(/["\\]/g, "\\$&")}")`;
  });
}

type Tree =
  | { k: "value"; v: Value }
  | { k: "ref"; id: string }
  | { k: "call"; f: string; args: Tree[] }
  | { k: "op"; op: string; a: Tree; b: Tree }
  | { k: "neg"; a: Tree }
  | { k: "not"; a: Tree };

function read(src: string): Tree {
  const toks = tokens(src);
  let i = 0;
  let depth = 0;
  const peek = () => toks[i];
  const isOp = (...ops: string[]) => (peek().t === "op" || (peek().t === "name" && WORDS.has(peek().v))) && ops.includes(peek().v);
  const expect = (op: string) => (isOp(op) ? i++ : fail(`A “${op}” is missing`));

  function left(next: () => Tree, ops: Record<string, string>): Tree {
    let a = next();
    while (isOp(...Object.keys(ops))) {
      const op = ops[toks[i++].v];
      a = { k: "op", op, a, b: next() };
    }
    return a;
  }
  const same1 = (...ops: string[]) => Object.fromEntries(ops.map((o) => [o, o]));
  function expr(): Tree {
    if (++depth > MAX_DEPTH) fail("That formula is too deeply nested");
    const a = or();
    let out = a;
    if (isOp("?")) {
      i++;
      const yes = expr();
      expect(":");
      out = { k: "call", f: "if", args: [a, yes, expr()] };
    }
    depth--;
    return out;
  }
  const or = () => left(and, { or: "or", "||": "or" });
  const and = () => left(not, { and: "and", "&&": "and" });
  function not(): Tree {
    let n = 0;
    while (isOp("not")) {
      i++;
      n++;
    }
    const a = equal();
    return n === 0 ? a : n % 2 ? { k: "not", a } : { k: "not", a: { k: "not", a } };
  }
  const equal = () => left(compare, same1("==", "!="));
  const compare = () => left(sum, same1(">", ">=", "<", "<="));
  const sum = () => left(product, same1("+", "-"));
  const product = () => left(unary, same1("*", "/", "%"));
  function unary(): Tree {
    if (++depth > MAX_DEPTH) fail("That formula is too deeply nested");
    let out: Tree;
    if (isOp("-", "!")) out = toks[i++].v === "-" ? { k: "neg", a: unary() } : { k: "not", a: unary() };
    else if (isOp("+")) {
      i++;
      out = unary();
    } else {
      out = atom();
      if (isOp("^")) {
        i++;
        out = { k: "op", op: "^", a: out, b: unary() };
      }
    }
    depth--;
    return out;
  }
  function atom(): Tree {
    const t = toks[i++];
    if (t.t === "num") return { k: "value", v: Number(t.v) };
    if (t.t === "str") return { k: "value", v: t.v };
    if (t.t === "ref") return { k: "ref", id: t.v };
    if (t.t === "op" && t.v === "(") {
      const a = expr();
      expect(")");
      return a;
    }
    if (t.t === "name") {
      if (t.v === "true" || t.v === "false") return { k: "value", v: t.v === "true" };
      if (!WORDS.has(t.v)) {
        if (!isOp("(")) return fail(`There's no column called “${t.v}”`);
        i++;
        const args: Tree[] = [];
        if (!isOp(")")) {
          args.push(expr());
          while (isOp(",")) {
            i++;
            args.push(expr());
          }
        }
        expect(")");
        if (t.v === "prop") return fail(`There's no column called “${args[0]?.k === "value" ? showValue(args[0].v) : ""}”`);
        if (!Object.hasOwn(ARGS, t.v)) return fail(`There's no function called “${t.v}”`);
        const [min, max] = ARGS[t.v];
        if (args.length < min || args.length > max) return fail(`${t.v}() needs ${min === max ? min : max === Infinity ? `at least ${min}` : `${min} to ${max}`} value${max === 1 ? "" : "s"}`);
        return { k: "call", f: t.v, args };
      }
    }
    return fail(t.t === "end" ? "The formula isn't finished" : `I didn't expect “${t.v}” there`);
  }
  if (peek().t === "end") return { k: "value", v: null };
  const tree = expr();
  if (peek().t !== "end") fail(`I didn't expect “${peek().v}” there`);
  return tree;
}

// ── working out ────────────────────────────────────────────────────────────
/** Every function, and how few and how many values it takes. */
const ARGS: Record<string, [number, number]> = {
  if: [3, 3], empty: [1, 1], length: [1, 1], contains: [2, 2], replace: [3, 3], lower: [1, 1], upper: [1, 1], concat: [1, Infinity], format: [1, 1],
  toNumber: [1, 1], round: [1, 2], floor: [1, 1], ceil: [1, 1], abs: [1, 1], sqrt: [1, 1], min: [1, Infinity], max: [1, Infinity], sum: [1, Infinity],
  now: [0, 0], today: [0, 0], dateAdd: [3, 3], dateSubtract: [3, 3], dateBetween: [3, 3], formatDate: [2, 2],
  year: [1, 1], month: [1, 1], date: [1, 1], day: [1, 1],
};
export const FUNCTIONS = Object.keys(ARGS);

/** With an empty cell, sums and dates are empty too. */
const MATHS: Record<string, (v: Value[]) => Value> = {
  round: ([a, p = 0]) => {
    const k = 10 ** Math.max(-12, Math.min(12, Math.trunc(num(p))));
    return finite(Math.round(num(a) * k) / k);
  },
  floor: ([a]) => Math.floor(num(a)),
  ceil: ([a]) => Math.ceil(num(a)),
  abs: ([a]) => Math.abs(num(a)),
  sqrt: ([a]) => finite(Math.sqrt(num(a))),
  dateAdd: ([d, n, u]) => addTo(date(d), num(n), unitOf(u)),
  dateSubtract: ([d, n, u]) => addTo(date(d), -num(n), unitOf(u)),
  dateBetween: ([a, b, u]) => between(date(a), date(b), unitOf(u)),
  formatDate: ([d, p]) => formatDate(date(d), str(p)),
  year: ([d]) => new Date(date(d).ms).getFullYear(),
  month: ([d]) => new Date(date(d).ms).getMonth() + 1,
  date: ([d]) => new Date(date(d).ms).getDate(),
  // As in Notion: Monday is 1, Sunday is 7.
  day: ([d]) => new Date(date(d).ms).getDay() || 7,
};
const OTHERS: Record<string, (v: Value[], now: Date) => Value> = {
  empty: ([a]) => isEmpty(a),
  length: ([a]) => (Array.isArray(a) ? a.length : str(a).length),
  contains: ([a, b]) => (Array.isArray(a) ? a.includes(str(b)) : str(a).toLowerCase().includes(str(b).toLowerCase())),
  replace: ([a, b, c]) => (str(b) === "" ? str(a) : text(str(a).split(str(b)).join(str(c).slice(0, 200)))),
  lower: ([a]) => str(a).toLowerCase(),
  upper: ([a]) => str(a).toUpperCase(),
  concat: (v) => text(v.map(str).join("")),
  format: ([a]) => str(a),
  toNumber: ([a]) => {
    if (typeof a === "boolean") return Number(a);
    const s = str(a).replace(/,/g, "").trim();
    return s === "" || Number.isNaN(Number(s)) ? null : finite(Number(s));
  },
  min: (v) => smallest(v, (a) => Math.min(...a)),
  max: (v) => smallest(v, (a) => Math.max(...a)),
  sum: (v) => smallest(v, (a) => a.reduce((x, y) => x + y, 0)),
  now: (_, now) => new FDate(now.getTime(), true),
  today: (_, now) => new FDate(new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime(), false),
};
function smallest(v: Value[], f: (n: number[]) => number): Value {
  const n = v.filter((x) => !isEmpty(x)).map(num);
  return n.length ? f(n) : null;
}

function operate(op: string, a: Value, b: Value): Value {
  if (op === "==") return same(a, b);
  if (op === "!=") return !same(a, b);
  if (op === "+" && (typeof a === "string" || typeof b === "string" || Array.isArray(a) || Array.isArray(b))) return text(str(a) + str(b));
  const compares = op === ">" || op === "<" || op === ">=" || op === "<=";
  if (isEmpty(a) || isEmpty(b)) return compares ? false : null;
  if (compares) {
    const o = order(a, b);
    return op === ">" ? o > 0 : op === "<" ? o < 0 : op === ">=" ? o >= 0 : o <= 0;
  }
  const x = num(a);
  const y = num(b);
  if ((op === "/" || op === "%") && y === 0) return fail("That divides by zero");
  return finite(op === "+" ? x + y : op === "-" ? x - y : op === "*" ? x * y : op === "/" ? x / y : op === "%" ? x % y : x ** y);
}

const trees = new Map<string, Tree>();
function treeOf(stored: string): Tree {
  const known = trees.get(stored);
  if (known) return known;
  const tree = read(stored);
  if (trees.size > 200) trees.clear();
  trees.set(stored, tree);
  return tree;
}

/** Work out a saved formula. `column` gives a column's value in this row. Throws FormulaError with something to show. */
export function run(stored: string, column: (id: string) => Value, now = new Date()): Value {
  const go = (t: Tree): Value => {
    if (t.k === "value") return t.v;
    if (t.k === "ref") return column(t.id);
    if (t.k === "not") return !bool(go(t.a));
    if (t.k === "neg") {
      const v = go(t.a);
      return isEmpty(v) ? null : -num(v);
    }
    if (t.k === "op") {
      if (t.op === "and") return bool(go(t.a)) && bool(go(t.b));
      if (t.op === "or") return bool(go(t.a)) || bool(go(t.b));
      return operate(t.op, go(t.a), go(t.b));
    }
    if (t.f === "if") return bool(go(t.args[0])) ? go(t.args[1]) : go(t.args[2]);
    const v = t.args.map(go);
    if (Object.hasOwn(MATHS, t.f)) return v.some(isEmpty) ? null : MATHS[t.f](v);
    return OTHERS[t.f](v, now);
  };
  return go(treeOf(stored));
}
