import { describe, expect, it } from "vitest";
import type { ParticleKind } from "./particles";
import { dropRefusal, kindAfterDrop } from "./placing";

describe("kindAfterDrop", () => {
  it.each([
    ["hadron", "field", "hadron"],
    ["quark", "field", "lepton"],
    ["lepton", "field", "lepton"],
    ["neutrino", "field", "lepton"],
    ["hadron", "hadron", "quark"],
    ["quark", "hadron", "quark"],
    ["lepton", "hadron", "quark"],
    ["neutrino", "hadron", "quark"],
    ["hadron", "quark", "neutrino"],
    ["quark", "lepton", "neutrino"],
    ["neutrino", "quark", "neutrino"],
    ["quark", "neutrino", null],
    ["field", "field", null],
  ] as [ParticleKind, ParticleKind, ParticleKind | null][])("a %s dropped into a %s becomes %s", (d, i, k) => expect(kindAfterDrop(d, i)).toBe(k));
});

describe("dropRefusal", () => {
  it("refuses a hadron with quarks into a hadron", () =>
    expect(dropRefusal("hadron", ["quark", "quark", "quark"], "hadron")).toBe("Move its 3 quarks out first."));
  it("lets a hadron holding only neutrinos become a quark", () => expect(dropRefusal("hadron", ["neutrino"], "hadron")).toBeNull());
  it("refuses a lepton with a neutrino into a quark", () => expect(dropRefusal("lepton", ["neutrino"], "quark")).toBe("Move its 1 neutrino out first."));
  it("refuses anything into a neutrino", () => expect(dropRefusal("quark", [], "neutrino")).toMatch(/can't hold/));
  it("refuses dragging a field", () => expect(dropRefusal("field", [], "field")).toMatch(/field/i));
  it("allows a lepton with neutrinos into a hadron", () => expect(dropRefusal("lepton", ["neutrino", "neutrino"], "hadron")).toBeNull());
  it("allows a hadron with quarks into a field", () => expect(dropRefusal("hadron", ["quark"], "field")).toBeNull());
});
