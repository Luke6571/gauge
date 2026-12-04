import { describe, expect, it } from "vitest";
import { KIND_LABEL, kindOf, kindsUnder, kindWord, levelOf } from "./particles";

describe("particle kinds", () => {
  it.each([
    ["field", null, "field"],
    ["topic", "field", "hadron"],
    ["concept", "topic", "quark"],
    ["concept", "field", "lepton"],
    ["detail", "concept", "neutrino"],
  ] as const)("a %s under %s is a %s", (level, parent, kind) => expect(kindOf(level, parent)).toBe(kind));

  it("says what can go where", () => {
    expect(kindsUnder(null)).toEqual(["field"]);
    expect(kindsUnder("field")).toEqual(["hadron", "lepton"]);
    expect(kindsUnder("hadron")).toEqual(["quark"]);
    expect(kindsUnder("quark")).toEqual(["neutrino"]);
    expect(kindsUnder("lepton")).toEqual(["neutrino"]);
    expect(kindsUnder("neutrino")).toEqual([]);
  });
  it("maps kinds back to database levels", () => {
    expect(levelOf("hadron")).toBe("topic");
    expect(levelOf("lepton")).toBe("concept");
    expect(levelOf("quark")).toBe("concept");
    expect(levelOf("neutrino")).toBe("detail");
  });
  it("names them", () => {
    expect(KIND_LABEL.lepton).toBe("Lepton");
    expect(kindWord("neutrino")).toBe("neutrino");
  });
});
