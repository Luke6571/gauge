import { describe, expect, it } from "vitest";
import { KIND_LABEL, kindOf, kindsUnder, kindWord, levelOf } from "./particles";
import { INTERACTION_LABEL, interactionOf, type ParticleKind } from "./particles";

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
    expect(kindsUnder("hadron")).toEqual(["quark", "neutrino"]);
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

describe("interactionOf", () => {
  const p = (kind: ParticleKind, parent_id: string | null = null) => ({ kind, parent_id });
  it("joins fields by the Higgs", () => expect(interactionOf(p("field"), p("field"))).toBe("higgs"));
  it("binds quarks of one hadron strongly", () => expect(interactionOf(p("quark", "H"), p("quark", "H"))).toBe("strong"));
  it("joins quarks of different hadrons electromagnetically", () => expect(interactionOf(p("quark", "H"), p("quark", "K"))).toBe("em"));
  it("is weak whenever a neutrino is involved", () => expect(interactionOf(p("lepton", "F"), p("neutrino", "Q"))).toBe("weak"));
  it("joins a hadron and a lepton electromagnetically", () => expect(interactionOf(p("hadron", "F"), p("lepton", "F"))).toBe("em"));
  it("names them", () => expect(INTERACTION_LABEL.em).toBe("Electromagnetic"));
});
