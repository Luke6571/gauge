import { describe, expect, it } from "vitest";
import { toPlainText } from "@/components/editor/plain-text";
import * as m from "./model";
import { toStored } from "./formula";

/** A table with the given columns (after Name) and rows of cells in column order. */
export function tableOf(types: m.ColumnType[], rows: (m.Cell | null)[][], extra: Partial<m.Column>[] = []): m.Table {
  let t = m.newTable("T");
  for (const type of types) t = m.addColumn(t, type).table;
  t = { ...t, columns: t.columns.map((c, i) => ({ ...c, ...extra[i] })), rows: [], nextN: 1 };
  for (const cells of rows) {
    const a = m.addRow(t);
    t = cells.reduce<m.Table>((acc, v, i) => m.setCell(acc, a.id, acc.columns[i].id, v), a.table);
  }
  return t;
}
const opts = (...names: string[]): m.Option[] => names.map((name) => ({ id: name, name, colour: "blue" }));
const texts = (t: m.Table, i: number) => t.rows.map((r) => m.calcFor(t).text(t.columns[i], r));

describe("a new lattice", () => {
  it("has one table, one Name column, one empty row", () => {
    const l = m.newLattice();
    expect(l.tables.length).toBe(1);
    expect(l.tables[0].columns.map((c) => [c.name, c.type])).toEqual([["Name", "text"]]);
    expect(l.tables[0].rows.length).toBe(1);
    expect(m.parseLattice(JSON.stringify(l))).toEqual(l);
  });
  it.each(["", "{", "null", "{}", '{"v":2,"tables":[]}', '{"v":1,"tables":[{}]}'])("damaged data %s is not read", (s) => expect(m.parseLattice(s)).toBeNull());
});

describe("columns", () => {
  it("names are free", () => {
    const t = tableOf(["text", "text"], []);
    expect(t.columns.map((c) => c.name)).toEqual(["Name", "Text", "Text 2"]);
    expect(m.renameColumn(t, t.columns[1].id, " name ").columns[1].name).toBe("name 2");
    expect(m.renameColumn(t, t.columns[1].id, "  ")).toBe(t);
  });
  it("the Name stays, first", () => {
    const t = tableOf(["number"], []);
    expect(m.deleteColumn(t, t.columns[0].id)).toBe(t);
    expect(m.moveColumn(t, t.columns[0].id, 1)).toBe(t);
    expect(m.moveColumn(t, t.columns[1].id, -1)).toBe(t);
    expect(m.convertColumn(t, t.columns[0].id, "number").table).toBe(t);
  });
  it("deleting one takes its cells, sorts and filters", () => {
    let t = tableOf(["number"], [["a", 1]]);
    const id = t.columns[1].id;
    t = { ...t, sorts: [{ col: id }], filter: { join: "and", rules: [{ id: "r", col: id, op: "eq" }, { id: "g", join: "or", rules: [{ id: "s", col: id, op: "eq" }] }] } };
    const out = m.deleteColumn(t, id);
    expect([out.sorts, out.filter.rules, Object.keys(out.rows[0].cells).length]).toEqual([[], [], 1]);
  });
  it("deleting an option clears it everywhere", () => {
    const t = tableOf(["multi"], [["a", ["x", "y"]]], [{}, { options: opts("x", "y") }]);
    const out = m.deleteOption({ ...t, filter: { join: "and", rules: [{ id: "r", col: t.columns[1].id, op: "contains", value: ["x"] }] } }, t.columns[1].id, "x");
    expect(texts(out, 1)).toEqual(["y"]);
    expect((out.filter.rules[0] as m.Rule).value).toEqual([]);
  });
});

describe("IDs", () => {
  it("number rows, with a prefix, and are never reused", () => {
    let t = tableOf(["id"], [["a"], ["b"]], [{}, { prefix: "PZ" }]);
    expect(texts(t, 1)).toEqual(["PZ-1", "PZ-2"]);
    t = m.addRow(m.deleteRow(t, t.rows[1].id)).table;
    expect(texts(t, 1)).toEqual(["PZ-1", "PZ-3"]);
    t = m.duplicateRow(t, t.rows[0].id).table;
    expect(texts(t, 1)).toEqual(["PZ-1", "PZ-4", "PZ-3"]);
  });
  it("only one to a table", () => {
    const t = tableOf(["id", "text"], []);
    expect(m.convertColumn(t, t.columns[2].id, "id").table).toBe(t);
  });
});

describe("formulas in a table", () => {
  const withF = (...f: string[]) => {
    const t = tableOf(["number", ...f.map(() => "formula" as const)], [["a", 2], ["b"]]);
    return { ...t, columns: t.columns.map((c, i) => (i > 1 ? { ...c, formula: toStored(f[i - 2], t.columns) } : c)) };
  };
  it("use other columns, and other formulas", () => {
    const t = withF("Number * 2", "Formula + 1");
    expect([texts(t, 2), texts(t, 3)]).toEqual([["4", ""], ["5", ""]]);
  });
  it("survive a rename, and say so when a column goes", () => {
    const t = withF("Number * 2");
    expect(texts(m.renameColumn(t, t.columns[1].id, "Rest mass"), 2)[0]).toBe("4");
    const d = m.deleteColumn(t, t.columns[1].id);
    expect(String(m.calcFor(d).value(d.columns[1], d.rows[0]))).toContain("deleted");
  });
  it("loops are errors", () => {
    const t = withF('prop("Formula 2")', "Formula");
    const c = m.calcFor(t);
    for (const i of [2, 3]) expect(String(c.value(t.columns[i], t.rows[0]))).toContain("uses itself");
  });
});

describe("changing a column's type", () => {
  const to = (from: m.ColumnType, type: m.ColumnType, cells: (m.Cell | null)[], extra: Partial<m.Column> = {}) => {
    const t = tableOf([from], cells.map((c) => [null, c]), [{}, extra]);
    const out = m.convertColumn(t, t.columns[1].id, type);
    return { lost: out.lost, texts: texts(out.table, 1), col: out.table.columns[1] };
  };
  it.each<[m.ColumnType, m.ColumnType, (m.Cell | null)[], string[], number]>([
    ["text", "number", ["1,200", "abc", null], ["1200", "", ""], 1],
    ["number", "text", [3, null], ["3", ""], 0],
    ["text", "select", ["a", "A", "b"], ["a", "a", "b"], 0],
    ["text", "multi", ["a, b", "b"], ["a, b", "b"], 0],
    ["text", "person", ["Ana, Bo"], ["Ana, Bo"], 0],
    ["text", "date", ["2026-12-08", "soon"], ["8 Dec 2026", ""], 1],
    ["date", "text", [{ start: "2026-12-08" }], ["8 Dec 2026"], 0],
    ["checkbox", "text", [true, null], ["Yes", ""], 0],
    ["text", "checkbox", ["yes", "hello"], ["Yes", ""], 1],
    ["files", "text", [[{ name: "a", url: "/api/files/x" }]], ["/api/files/x"], 1],
    ["text", "formula", ["a"], [""], 1],
    ["checkbox", "formula", [null], [""], 0],
  ])("%s → %s", (from, type, cells, want, lost) => {
    const r = to(from, type, cells);
    expect([r.texts, r.lost]).toEqual([want, lost]);
  });
  it("keeps options between kinds of select, and counts the extras lost", () => {
    const r = to("multi", "status", [["x", "y"], ["y"]], { options: opts("x", "y") });
    expect([r.texts, r.lost]).toEqual([["x", "y"], 1]);
    expect(r.col.options!.every((o) => o.group === "todo")).toBe(true);
  });
});

describe("what people type", () => {
  it.each([["1,200.5", 1200.5], ["5%", 0.05], ["-3", -3], [".5", 0.5], ["1e3", 1000], ["abc", null], ["", null], ["1.2.3", null]])("number %s", (s, n) => expect(m.readNumber(s)).toBe(n));
  it.each([
    ["example.com", "https://example.com/"],
    ["https://a.b/c", "https://a.b/c"],
    ["localhost:3000", "https://localhost:3000/"],
    ["javascript:alert(1)", undefined],
    [" javascript:alert(1)", undefined],
    ["data:text/html,x", undefined],
    ["hello", undefined],
    ["//evil", undefined],
  ])("address %s", (s, href) => expect(m.safeHref(s)).toBe(href));
  it("email", () => {
    expect(m.safeHref("a@b.com", "email")).toBe("mailto:a@b.com");
    expect(m.safeHref("a@b.com?bcc=x", "email")).toBeUndefined();
  });
});

it("a lattice's words join the note's", () => {
  const t = tableOf(["number"], [["Electron", 0.511], [null, null]]);
  const block = { type: "lattice", props: { data: JSON.stringify({ v: 1, tables: [t] }) } };
  expect(toPlainText([block])).toBe("T\nName: Electron; Number: 0.511");
  expect(toPlainText([{ type: "lattice", props: { data: "bad" } }])).toBe("");
});
it("a stored file's address can be found in the saved note", () => {
  const url = "/api/files/00000000-0000-4000-8000-000000000000";
  const t = tableOf(["files"], [["a", [{ name: "x", url }]]]);
  expect(JSON.stringify([{ props: { data: JSON.stringify({ v: 1, tables: [t] }) } }])).toContain(url);
});
