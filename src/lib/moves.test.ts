import { describe, expect, it } from "vitest";
import { fakeSupabase } from "../../test/fakes/supabase";
import { confine, deconfine, hadronize, moveTargets, movesFor, place, tunnel } from "./moves";
import { restore } from "./undo";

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
  it("makes a quark its own hadron; its neutrinos stay neutrinos of the new hadron", async () => {
    const s = universe();
    await hadronize(s as never, "pauli");
    expect(row(s, "pauli")).toMatchObject({ level: "topic", parent_id: "phys", ...unplaced });
    expect(row(s, "up")).toMatchObject({ level: "detail", parent_id: "pauli", ...unplaced });
    expect(row(s, "down")).toMatchObject({ level: "detail", parent_id: "pauli" });
  });
  it("refuses a lepton and a hadron", async () => {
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

describe("undo records", () => {
  it("deconfine says what it changed: the quark and its neutrinos", async () => {
    const s = universe();
    const rec = await deconfine(s as never, "pauli");
    expect(rec.label).toBe("Deconfined Pauli");
    const pauli = rec.rows.find((r) => r.id === "pauli")!;
    expect(pauli.before).toMatchObject({ parent_id: "spin", x: 2, pinned: true });
    expect(pauli.after).toMatchObject({ parent_id: "phys", x: null, pinned: false });
    expect(rec.rows.map((r) => r.id).sort()).toEqual(["down", "pauli", "up"]);
  });
  it("restore puts every row back, positions included", async () => {
    const s = universe();
    const rec = await deconfine(s as never, "pauli");
    await restore(s as never, rec);
    expect(row(s, "pauli")).toMatchObject({ parent_id: "spin", level: "concept", x: 2, y: 2, pinned: true });
    expect(row(s, "up")).toMatchObject({ x: 3, pinned: true });
  });
});

describe("place", () => {
  it("drops a lepton into a hadron as its last quark", async () => {
    const s = universe();
    const rec = await place(s as never, "planck", "spin", null);
    expect(rec.label).toBe("Moved Planck");
    expect(row(s, "planck")).toMatchObject({ level: "concept", parent_id: "spin", ...unplaced });
    expect(row(s, "pauli").sort_order).toBe(0);
    expect(row(s, "planck").sort_order).toBe(1);
  });
  it("drops a neutrino into a field just before a lepton, numbering both lists without gaps", async () => {
    const s = universe();
    await place(s as never, "up", "phys", "planck");
    expect(row(s, "up")).toMatchObject({ level: "concept", parent_id: "phys" });
    const kids = s.db().nodes.filter((n) => n.parent_id === "phys").sort((a, b) => Number(a.sort_order) - Number(b.sort_order));
    expect(kids.map((n) => n.id)).toEqual(["up", "planck", "spin"]); // unsaved order sorts by name
    expect(kids.map((n) => n.sort_order)).toEqual([0, 1, 2]);
    expect(row(s, "down").sort_order).toBe(0);
  });
  it("reorders within a parent without clearing map spots", async () => {
    const s = universe();
    await place(s as never, "planck", "phys", "spin");
    expect(row(s, "planck")).toMatchObject({ sort_order: 0, x: 5, pinned: true });
    expect(row(s, "spin").sort_order).toBe(1);
  });
  it("refuses a particle into itself or its own descendant", async () => {
    await expect(place(universe() as never, "spin", "spin", null)).rejects.toThrow("It can't go inside itself.");
    await expect(place(universe() as never, "spin", "pauli", null)).rejects.toThrow("It can't go inside itself.");
  });
  it("refuses a hadron with a quark into another hadron, changing nothing", async () => {
    const s = universe();
    await expect(place(s as never, "spin", "eigen", null)).rejects.toThrow("Move its 1 quark out first.");
    expect(row(s, "spin").parent_id).toBe("phys");
  });
  it("refuses a missing place, changing nothing", async () => {
    const s = universe();
    await expect(place(s as never, "planck", "gone", null)).rejects.toThrow("That place no longer exists");
    expect(row(s, "planck")).toMatchObject({ parent_id: "phys", x: 5 });
  });
  it("refuses a field", async () => {
    await expect(place(universe() as never, "phys", "maths", null)).rejects.toThrow(/field/i);
  });
  it("can be undone exactly", async () => {
    const s = universe();
    const rec = await place(s as never, "up", "phys", "planck");
    await restore(s as never, rec);
    expect(row(s, "up")).toMatchObject({ level: "detail", parent_id: "pauli", x: 3, pinned: true });
    expect(row(s, "planck")).toMatchObject({ parent_id: "phys", x: 5 });
  });
  it("won't undo once the particle has moved again, and writes nothing", async () => {
    const s = universe();
    const rec = await place(s as never, "planck", "spin", null);
    await place(s as never, "planck", "eigen", null);
    await expect(restore(s as never, rec)).rejects.toThrow("Can't undo: Planck has changed since.");
    expect(row(s, "planck").parent_id).toBe("eigen");
    expect(row(s, "pauli").sort_order).toBe(0);
  });
  it("still undoes after a rename", async () => {
    const s = universe();
    const rec = await place(s as never, "planck", "spin", null);
    row(s, "planck").title = "Planck's constant";
    await restore(s as never, rec);
    expect(row(s, "planck").parent_id).toBe("phys");
  });
});

describe("review fixes", () => {
  it("won't undo when something now inside wouldn't fit the kind it returns to", async () => {
    const s = universe();
    const rec = await place(s as never, "up", "phys", null); // neutrino Up becomes a lepton
    s.db().nodes.push({ id: "kid", title: "Kid", level: "detail", parent_id: "up", x: null, y: null, pinned: false });
    await expect(restore(s as never, rec)).rejects.toThrow("Can't undo: Up has changed since.");
    expect(row(s, "up")).toMatchObject({ level: "concept", parent_id: "phys" });
  });
  it("won't undo once its old place is gone, and writes nothing", async () => {
    const s = universe();
    const rec = await place(s as never, "pauli", "eigen", null); // Spin's only quark moves to Maths' Eigen
    s.db().nodes = s.db().nodes.filter((n) => n.id !== "spin"); // Spin, now empty, is deleted
    const before = JSON.stringify(s.db().nodes);
    await expect(restore(s as never, rec)).rejects.toThrow("Can't undo: Pauli has changed since.");
    expect(JSON.stringify(s.db().nodes)).toBe(before);
  });
  it("only writes placement columns from a record", async () => {
    const s = universe();
    const rec = await place(s as never, "planck", "spin", null);
    (rec.rows[0].before as Record<string, unknown>).title = "Hacked";
    await restore(s as never, rec);
    expect(s.db().nodes.some((n) => n.title === "Hacked")).toBe(false);
  });
  it("refuses a drop before a particle that has gone from that place", async () => {
    const s = universe();
    await expect(place(s as never, "up", "phys", "eigen")).rejects.toThrow("That place has changed; try again.");
    expect(row(s, "up").parent_id).toBe("pauli");
  });
  it("refuses a drop whose kind isn't the one the user was shown", async () => {
    const s = universe();
    await expect(place(s as never, "up", "phys", null, "neutrino")).rejects.toThrow("That place has changed; try again.");
    expect(row(s, "up").parent_id).toBe("pauli");
    await place(s as never, "up", "phys", null, "lepton");
    expect(row(s, "up").level).toBe("concept");
  });
});
