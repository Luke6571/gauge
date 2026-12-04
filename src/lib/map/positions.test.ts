import { describe, expect, it } from "vitest";
import { fakeSupabase } from "../../../test/fakes/supabase";
import { savePositions } from "./positions";

describe("savePositions", () => {
  it("writes x, y and pinned for each node", async () => {
    const s = fakeSupabase({ nodes: [{ id: "a", x: null, y: null, pinned: false }, { id: "b", x: 1, y: 1, pinned: false }] });
    await savePositions(s as never, [{ id: "a", x: 10.5, y: -3, pinned: true }]);
    expect(s.db().nodes).toEqual([
      { id: "a", x: 10.5, y: -3, pinned: true },
      { id: "b", x: 1, y: 1, pinned: false },
    ]);
  });
  it("rejects bad input", async () => {
    const s = fakeSupabase({ nodes: [] });
    await expect(savePositions(s as never, [{ id: "a", x: Number.NaN, y: 0, pinned: false }])).rejects.toThrow();
    await expect(savePositions(s as never, Array.from({ length: 501 }, (_, i) => ({ id: `n${i}`, x: 0, y: 0, pinned: false })))).rejects.toThrow();
  });
});
