import { describe, expect, it } from "vitest";
import * as m from "./model";
import { visibleRows } from "./query";

const opts: m.Option[] = ["low", "mid", "high"].map((name) => ({ id: name, name, colour: "blue" }));
function base(): m.Table {
  let t = m.newTable("T");
  for (const type of ["number", "select", "multi", "date", "checkbox", "id", "formula"] as const) t = m.addColumn(t, type).table;
  t = { ...t, rows: [], nextN: 1, columns: t.columns.map((c) => (c.options ? { ...c, options: opts } : c.type === "formula" ? { ...c, formula: `⟦${t.columns[1].id}⟧ * 2` } : c.type === "id" ? { ...c, prefix: "P" } : c)) };
  const rows: (m.Cell | null)[][] = [
    ["Beta", 2, "high", ["low", "mid"], { start: "2026-12-08" }, true],
    ["alpha", 10, "low", ["high"], { start: "2026-12-01" }, null],
    ["gamma 10", null, null, null, { start: "2026-12-20" }, null],
    ["gamma 9", -1, "mid", ["mid"], null, true],
  ];
  for (const cells of rows) {
    const a = m.addRow(t);
    t = cells.reduce<m.Table>((acc, v, i) => m.setCell(acc, a.id, acc.columns[i].id, v), a.table);
  }
  return t;
}
const N = { name: 0, number: 1, select: 2, multi: 3, date: 4, check: 5, id: 6, formula: 7 };
const show = (t: m.Table, keep?: Set<string>) => visibleRows(t, m.calcFor(t), "2026-12-08", keep).map((r) => r.n).join("");
const rule = (t: m.Table, col: keyof typeof N, op: string, value?: string | string[]): m.Rule => ({ id: op, col: t.columns[N[col]].id, op, value });
const filtered = (col: keyof typeof N, op: string, value?: string | string[]) => {
  const t = base();
  return show({ ...t, filter: { join: "and", rules: [rule(t, col, op, value)] } });
};
const sorted = (...s: [keyof typeof N, boolean?][]) => {
  const t = base();
  return show({ ...t, sorts: s.map(([c, desc]) => ({ col: t.columns[N[c]].id, desc })) });
};

describe("sort", () => {
  it.each<[string, keyof typeof N, boolean, string]>([
    ["text, ignoring case, numbers in order", "name", false, "2143"],
    ["number, empty last", "number", false, "4123"],
    ["number down, empty still last", "number", true, "2143"],
    ["select by option order", "select", false, "2413"],
    ["multi-select by option order", "multi", false, "1423"],
    ["date", "date", false, "2134"],
    ["checkbox", "check", false, "2314"],
    ["ID down", "id", true, "4321"],
    ["formula", "formula", false, "4123"],
  ])("%s", (_, c, d, want) => expect(sorted([c, d])).toBe(want));
  it("several, in order", () => expect(sorted(["check", true], ["number", true])).toBe("1423"));
  it("leaves the rows' own order alone", () => {
    const t = base();
    show({ ...t, sorts: [{ col: t.columns[1].id }] });
    expect(t.rows.map((r) => r.n)).toEqual([1, 2, 3, 4]);
  });
});

describe("filter", () => {
  it.each<[keyof typeof N, string, string | string[] | undefined, string]>([
    ["name", "contains", "GAMMA", "34"],
    ["name", "lacks", "gamma", "12"],
    ["name", "is", "beta", "1"],
    ["name", "not", "beta", "234"],
    ["name", "starts", "al", "2"],
    ["name", "ends", "9", "4"],
    ["number", "gt", "1", "12"],
    ["number", "ne", "2", "234"],
    ["number", "eq", "-1", "4"],
    ["number", "le", "2", "14"],
    ["number", "empty", undefined, "3"],
    ["select", "is", ["low", "mid"], "24"],
    ["select", "not", ["low"], "134"],
    ["multi", "contains", ["mid"], "14"],
    ["multi", "lacks", ["mid"], "23"],
    ["multi", "filled", undefined, "124"],
    ["date", "is", "2026-12-08", "1"],
    ["date", "before", "2026-12-08", "2"],
    ["date", "after", "2026-12-08", "3"],
    ["date", "between", ["2026-12-01", "2026-12-08"], "12"],
    ["date", "between", ["2026-12-08", ""], "13"],
    ["date", "today", undefined, "1"],
    ["date", "past", undefined, "12"],
    ["date", "next", undefined, "1"],
    ["date", "empty", undefined, "4"],
    ["check", "yes", undefined, "14"],
    ["check", "no", undefined, "23"],
    ["id", "ge", "3", "34"],
    ["id", "eq", "P-2", "2"],
    ["formula", "gt", "3", "12"],
    ["name", "contains", "", "1234"],
    ["select", "is", [], "1234"],
    ["number", "gt", "abc", "1234"],
    ["number", "nonsense", "1", "1234"],
  ])("%s %s %s", (c, op, v, want) => expect(filtered(c, op, v)).toBe(want));

  it("any, all, and groups", () => {
    const t = base();
    const a = rule(t, "number", "gt", "5");
    const b = rule(t, "check", "yes");
    expect(show({ ...t, filter: { join: "or", rules: [a, b] } })).toBe("124");
    expect(show({ ...t, filter: { join: "and", rules: [a, b] } })).toBe("");
    expect(show({ ...t, filter: { join: "and", rules: [rule(t, "name", "lacks", "gamma"), { id: "g", join: "or", rules: [a, b] }] } })).toBe("12");
  });
  it("keeps a row just added", () => {
    const t = base();
    const a = m.addRow({ ...t, filter: { join: "and", rules: [rule(t, "name", "is", "beta")] } });
    expect(show(a.table, new Set([a.id]))).toBe("15");
    expect(show(a.table)).toBe("1");
  });
});
