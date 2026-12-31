import { describe, expect, it } from "vitest";
import { fakeSupabase } from "../../../test/fakes/supabase";
import { loadGraph } from "./load";

describe("loadGraph", () => {
  it("returns nodes, approved links backed by words with their type, and the link types", async () => {
    const s = fakeSupabase({
      nodes: [
        { id: "a", title: "A", level: "field", parent_id: null, x: 1, y: 2, pinned: true },
        { id: "b", title: "B", level: "field", parent_id: null, x: null, y: null, pinned: false },
      ],
      link_types: [{ id: "M", name: "mentions", colour: "#2563eb" }, { id: "U", name: "uses", colour: "#4f8cff" }],
      links: [
        { source_id: "a", target_id: "b", type_id: "M", status: "approved", origin: "text" },
        { source_id: "b", target_id: "a", type_id: "U", status: "approved", origin: "manual" },
        { source_id: "b", target_id: "a", type_id: "U", status: "suggested" },
        { source_id: "a", target_id: "gone", type_id: "M", status: "approved", origin: "text" },
      ],
    });
    const g = await loadGraph(s as never);
    expect(g.nodes.map((n) => n.id)).toEqual(["a", "b"]);
    expect(g.nodes[0]).toMatchObject({ x: 1, y: 2, pinned: true });
    expect(g.links).toEqual([{ source: "a", target: "b", type: "mentions", colour: "#2563eb" }]);
    expect(g.types.map((t) => t.name)).toEqual(["mentions", "uses"]);
  });
  it("finds every link and page when there are more than the database gives at once", async () => {
    const id = (i: number) => String(i).padStart(5, "0");
    const nodes = Array.from({ length: 2300 }, (_, i) => ({ id: id(i), title: `P${i % 7}`, level: "topic", parent_id: null }));
    const links = Array.from({ length: 2000 }, (_, i) => ({ id: id(i), source_id: id(i), target_id: id(i + 1), type_id: "M", status: "approved", origin: "text" }));
    const g = await loadGraph(fakeSupabase({ nodes, link_types: [{ id: "M", name: "mentions", colour: "#2563eb" }], links }) as never);
    expect(new Set(g.nodes.map((n) => n.id)).size).toBe(2300);
    expect(new Set(g.links.map((l) => l.source)).size).toBe(2000);
  });
  it("knows how faded particles are only when decay is on", async () => {
    const s = fakeSupabase({ nodes: [{ id: "a", title: "A", level: "topic", parent_id: null, excited_at: "2020-01-01" }], link_types: [], links: [] });
    expect((await loadGraph(s as never)).nodes[0].excited_at).toBeUndefined();
    expect((await loadGraph(s as never, true)).nodes[0].excited_at).toBe("2020-01-01");
  });
});
