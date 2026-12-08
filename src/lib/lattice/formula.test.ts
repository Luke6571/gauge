import { describe, expect, it } from "vitest";
import { FDate, parseDate, run, showValue, toShown, toStored, type Value } from "./formula";

const cols = [{ id: "m", name: "Mass" }, { id: "h", name: "Half life" }, { id: "s", name: "Status" }, { id: "d", name: "Day" }, { id: "q", name: 'A "b"' }];
const vals: Record<string, Value> = { m: 10, h: null, s: "Done", d: parseDate("2026-01-31"), q: ["x", "y"] };
const now = new Date(2026, 11, 8, 14, 30);
const calc = (src: string) => run(toStored(src, cols), (id) => vals[id] ?? null, now);

describe("formula", () => {
  it.each<[string, Value]>([
    ["1 + 2 * 3", 7],
    ["(1 + 2) * 3", 9],
    ["-2 ^ 2", -4],
    ["2 ^ 3 ^ 2", 512],
    ["7 % 4", 3],
    ["Mass * 2", 20],
    ["mass * 2", 20],
    ['prop("Half life") * 2', null],
    ['if(Status == "Done", "✓", "")', "✓"],
    ['Status != "Done" ? 1 : 2', 2],
    ["not true or true", true],
    ["!false and Mass > 5", true],
    ['"a" + 1', "a1"],
    ["empty(prop(\"Half life\"))", true],
    ["round(2.345, 2)", 2.35],
    ["min(3, 1, 2)", 1],
    ["sum(1, 2, Mass)", 13],
    ['toNumber("1,200")', 1200],
    ['contains(prop("A \\"b\\""), "x")', true],
    ['length("abc")', 3],
    ['replace("a.b.c", ".", "-")', "a-b-c"],
    ['concat("a", 1, true)', "a1Yes"],
    ["year(Day)", 2026],
    ['dateBetween(Day, dateSubtract(Day, 3, "days"), "days")', 3],
    ['formatDate(now(), "D MMM YYYY HH:mm")', "8 Dec 2026 14:30"],
    ["day(today())", 2],
    ["", null],
  ])("%s", (src, want) => expect(calc(src)).toEqual(want));

  it("ends a month on its last day", () => expect(showValue(calc('dateAdd(Day, 1, "month")'))).toBe("28 Feb 2026"));
  it("rejects days that don't exist", () => expect(parseDate("2026-02-30")).toBeNull());
  it("compares days", () => expect(calc("Day < today()")).toBe(true));
  it("today is a whole day", () => expect((calc("today()") as FDate).time).toBe(false));

  it.each([
    ["1 /", "isn't finished"],
    ["1 / 0", "divides by zero"],
    ["Nope + 1", "no column called “Nope”"],
    ["nope(1)", "no function called “nope”"],
    ["constructor(1)", "no function"],
    ['"abc', "missing"],
    ["(1", "missing"],
    ["1 2", "didn't expect"],
    ['"a" * 2', "needs a number"],
    ["round()", "needs 1 to 2"],
    ["sqrt(-1)", "isn't a number"],
    ["(".repeat(500) + "1" + ")".repeat(500), "nested"],
    ["-".repeat(500) + "1", "nested"],
    ["1" + "+1".repeat(2000), "too long"],
  ])("%s → error", (src, want) => expect(() => calc(src)).toThrow(want));

  it("follows a renamed column", () => {
    const stored = toStored("Mass * 2 + Day", cols);
    expect(stored).not.toContain("Mass");
    expect(toShown(stored, [{ id: "m", name: "Rest mass" }, { id: "d", name: "Day" }])).toBe('prop("Rest mass") * 2 + Day');
    expect(toShown(stored, [])).toContain("deleted column");
  });
  it("goes there and back with quotes in the name", () => {
    const stored = toStored('prop("A \\"b\\"")', cols);
    expect(stored).toBe("⟦q⟧");
    expect(toStored(toShown(stored, cols), cols)).toBe(stored);
  });
  it("leaves words inside quotes alone", () => expect(toStored('"Mass"', cols)).toBe('"Mass"'));
});
