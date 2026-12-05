import { describe, expect, it } from "vitest";
import { fakeSupabase } from "../../test/fakes/supabase";
import { confine, deconfine, hadronize, moveTargets, movesFor, tunnel } from "./moves";

// Physics: hadron Spin {quark Pauli {neutrino Up, neutrino Down}}, lepton Planck · Maths: hadron Eigen
const universe = () =>
  fakeSupabase({
    nodes: [
      { id: "phys", title: "Physics", level: "field", parent_id: null, x: 0, y: 0, pinned: true },
      { id: "maths", title: "Maths", level: "field", parent_id: null, x: 9, y: 9, pinned: true },
      { id: "spin", title: "Spin", level: "topic", parent_id: "phys", x: 1, y: 1, pinned: true },
      { id: "pauli", title: "Pauli", level: "concept", parent_id: "spin", x: 2, y: 2, pinned: true },
      { id: "up", title: "Up", level: "detail", parent_id: "pauli", x: 3, y: 3, pinned: true },
      { id: "down", title: "Down", level: "detail", parent_id: "pauli", x: 4, y: 4, pinned: false },
      { id: "planck", title: "Planck", level: "concept", parent_id: "phys", x: 5, y: 5, pinned: true },
      { id: "eigen", title: "Eigen", level: "topic", parent_id: "maths", x: 6, y: 6, pinned: true },
    ],
  });
const row = (s: ReturnType<typeof universe>, id: string) => s.db().nodes.find((n) => n.id === id)!;
const unplaced = { x: null, y: null, pinned: false };

describe("movesFor", () => {
  it.each([
    ["quark", ["deconfine", "hadronize", "tunnel"]],
    ["lepton", ["confine", "tunnel"]],
    ["hadron", ["tunnel"]],
    ["field", []],
    ["neutrino", []],
  ] as const)("a %s can %j", (kind, moves) => expect(movesFor(kind)).toEqual(moves));
});

describe("movesFor a hadron left with neutrinos", () => {
  it("offers Hadronize again so a half-done one can be finished", () => {
    expect(movesFor("hadron", { hasNeutrinos: true })).toEqual(["hadronize", "tunnel"]);
    expect(movesFor("hadron", { hasNeutrinos: false })).toEqual(["tunnel"]);
  });
});

describe("deconfine", () => {
  it("turns a quark into a lepton of its field and lets the map place it and its neutrinos afresh", async () => {
    const s = universe();
    await deconfine(s as never, "pauli");
    expect(row(s, "pauli")).toMatchObject({ level: "concept", parent_id: "phys", ...unplaced });
    expect(row(s, "up")).toMatchObject({ parent_id: "pauli", ...unplaced });
    expect(row(s, "spin")).toMatchObject({ x: 1, pinned: true });
  });
  it("refuses a lepton", async () => {
    await expect(deconfine(universe() as never, "planck")).rejects.toThrow("That move doesn't fit a lepton");
  });
});

describe("confine", () => {
  it("puts a lepton into a hadron (even of another field) as a quark", async () => {
    const s = universe();
    await confine(s as never, "planck", "eigen");
    expect(row(s, "planck")).toMatchObject({ level: "concept", parent_id: "eigen", ...unplaced });
  });
  it("refuses a quark", async () => {
    await expect(confine(universe() as never, "pauli", "eigen")).rejects.toThrow("That move doesn't fit a quark");
  });
  it("refuses a hadron that is gone, or something that isn't a hadron", async () => {
    const s = universe();
    await expect(confine(s as never, "planck", "nope")).rejects.toThrow("That hadron no longer exists");
    await expect(confine(s as never, "planck", "maths")).rejects.toThrow("That hadron no longer exists");
    expect(row(s, "planck")).toMatchObject({ parent_id: "phys", x: 5 });
  });
});

describe("hadronize", () => {
  it("makes a quark its own hadron, and its neutrinos that hadron's quarks", async () => {
    const s = universe();
    await hadronize(s as never, "pauli");
    expect(row(s, "pauli")).toMatchObject({ level: "topic", parent_id: "phys", ...unplaced });
    expect(row(s, "up")).toMatchObject({ level: "concept", parent_id: "pauli", ...unplaced });
    expect(row(s, "down")).toMatchObject({ level: "concept", parent_id: "pauli" });
  });
  it("finishes a hadronize that stopped halfway", async () => {
    const s = universe();
    Object.assign(row(s, "pauli"), { level: "topic", parent_id: "phys" });
    Object.assign(row(s, "up"), { level: "concept" });
    await hadronize(s as never, "pauli");
    expect(row(s, "down")).toMatchObject({ level: "concept", parent_id: "pauli" });
    expect(row(s, "pauli")).toMatchObject({ level: "topic", parent_id: "phys" });
  });
  it("refuses a lepton and a hadron with nothing left to do", async () => {
    await expect(hadronize(universe() as never, "planck")).rejects.toThrow("That move doesn't fit a lepton");
    await expect(hadronize(universe() as never, "spin")).rejects.toThrow("That move doesn't fit a hadron");
  });
});

describe("tunnel", () => {
  it("moves a quark to another field as a lepton", async () => {
    const s = universe();
    await tunnel(s as never, "pauli", "maths");
    expect(row(s, "pauli")).toMatchObject({ level: "concept", parent_id: "maths", ...unplaced });
    expect(row(s, "up")).toMatchObject({ parent_id: "pauli", ...unplaced });
  });
  it("moves a hadron; its quarks and neutrinos come along", async () => {
    const s = universe();
    await tunnel(s as never, "spin", "maths");
    expect(row(s, "spin")).toMatchObject({ level: "topic", parent_id: "maths", ...unplaced });
    expect(row(s, "pauli")).toMatchObject({ parent_id: "spin", ...unplaced });
    expect(row(s, "up")).toMatchObject({ parent_id: "pauli", ...unplaced });
  });
  it("refuses its own field, a missing field and a neutrino, changing nothing", async () => {
    const s = universe();
    await expect(tunnel(s as never, "pauli", "phys")).rejects.toThrow("It is already in that field");
    await expect(tunnel(s as never, "planck", "spin")).rejects.toThrow("That field no longer exists");
    await expect(tunnel(s as never, "up", "maths")).rejects.toThrow("That move doesn't fit a neutrino");
    expect(row(s, "pauli")).toMatchObject({ parent_id: "spin", x: 2 });
  });
});

describe("moveTargets", () => {
  it("offers every hadron to confine into, with its field", async () => {
    expect(await moveTargets(universe() as never, "planck", "confine")).toEqual([
      { id: "eigen", title: "Eigen", where: "Maths" },
      { id: "spin", title: "Spin", where: "Physics" },
    ]);
  });
  it("offers the other fields to tunnel to", async () => {
    expect(await moveTargets(universe() as never, "pauli", "tunnel")).toEqual([{ id: "maths", title: "Maths", where: null }]);
  });
});
