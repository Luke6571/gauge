import { describe, expect, it } from "vitest";
import { fakeSupabase } from "../../test/fakes/supabase";
import { setOrder } from "./nodes";
import { moveInList, oneAtATime } from "./reorder";

describe("moveInList", () => {
  const ids = ["a", "b", "c", "d"];
  it("moves to the front", () => expect(moveInList(ids, "c", "a")).toEqual(["c", "a", "b", "d"]));
  it("moves to the end", () => expect(moveInList(ids, "a", null)).toEqual(["b", "c", "d", "a"]));
  it("moves down before another", () => expect(moveInList(ids, "a", "d")).toEqual(["b", "c", "a", "d"]));
  it("dropping onto itself changes nothing", () => expect(moveInList(ids, "b", "b")).toEqual(ids));
  it("an unknown particle changes nothing", () => {
    expect(moveInList(ids, "x", "a")).toEqual(ids);
    expect(moveInList(ids, "a", "x")).toEqual(ids);
  });
});

describe("setOrder", () => {
  const db = () =>
    fakeSupabase({
      nodes: [
        { id: "f", level: "field", parent_id: null },
        { id: "g", level: "field", parent_id: null },
        { id: "a", level: "topic", parent_id: "f" },
        { id: "b", level: "concept", parent_id: "f" },
        { id: "c", level: "topic", parent_id: "g" },
      ],
    });
  it("numbers a field's particles in the order given", async () => {
    const s = db();
    await setOrder(s as never, "f", ["b", "a"]);
    const order = Object.fromEntries(s.db().nodes.map((n) => [n.id, n.sort_order]));
    expect(order).toMatchObject({ b: 0, a: 1 });
  });
  it("refuses particles of another field and changes nothing", async () => {
    const s = db();
    await expect(setOrder(s as never, "f", ["a", "c"])).rejects.toThrow("Those aren’t all in one field");
    expect(s.db().nodes.every((n) => n.sort_order === undefined)).toBe(true);
  });
});

describe("oneAtATime", () => {
  it("runs saves in order, and a failed one doesn't stop the next", async () => {
    const run = oneAtATime();
    const done: string[] = [];
    const failed = run(async () => {
      throw new Error("offline");
    });
    const next = run(async () => {
      done.push("second");
    });
    await expect(failed).rejects.toThrow("offline");
    await next;
    expect(done).toEqual(["second"]);
  });
});
