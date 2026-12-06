import { describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "../../test/fakes/supabase";

const h = vi.hoisted(() => ({ deleted: [] as string[] }));
vi.mock("@/lib/storage", () => ({
  deleteObject: async (bucket: string, key: string) => void h.deleted.push(`${bucket}:${key}`),
}));

import { allowedChildLevels } from "./levels";
import { childLevel, createNode, createParticle, updateNode, deleteNode, getNodeWithAncestors, listChildren, whatGoes } from "./nodes";

const sb = (t?: Parameters<typeof fakeSupabase>[0]) => fakeSupabase(t) as never;

describe("childLevel", () => {
  it("goes one level down", () => expect(childLevel("topic")).toBe("concept"));
  it("has nothing below detail", () => expect(childLevel("detail")).toBeNull());
});

describe("allowedChildLevels", () => {
  it("lets a field hold topics and concepts (leptons)", () => expect(allowedChildLevels("field")).toEqual(["topic", "concept"]));
  it("keeps one level down elsewhere", () => {
    expect(allowedChildLevels("topic")).toEqual(["concept", "detail"]);
    expect(allowedChildLevels("concept")).toEqual(["detail"]);
    expect(allowedChildLevels("detail")).toEqual([]);
  });
});

describe("createNode", () => {
  it("creates a concept straight under a field when asked (a lepton)", async () => {
    const s = sb({ nodes: [{ id: "f", level: "field", title: "Physics", parent_id: null }] });
    expect((await createNode(s, { title: "Planck constant", parentId: "f", level: "concept" })).level).toBe("concept");
  });
  it("refuses a level that cannot sit under the parent", async () => {
    const s = sb({ nodes: [{ id: "t", level: "topic", title: "QM", parent_id: "f" }] });
    await expect(createNode(s, { title: "x", parentId: "t", level: "topic" })).rejects.toThrow(/cannot sit under/);
  });
  it("defaults to one level down", async () => {
    const s = sb({ nodes: [{ id: "f", level: "field", title: "Physics", parent_id: null }] });
    expect((await createNode(s, { title: "QM", parentId: "f" })).level).toBe("topic");
  });
  it("creates a field when there is no parent", async () => {
    expect((await createNode(sb(), { title: "Physics" })).level).toBe("field");
  });
  it("creates a detail under a concept", async () => {
    const s = sb({ nodes: [{ id: "c", level: "concept", title: "Tunneling", parent_id: "t" }] });
    expect((await createNode(s, { title: "WKB derivation", parentId: "c" })).level).toBe("detail");
  });
  it("refuses children under a detail", async () => {
    const s = sb({ nodes: [{ id: "d", level: "detail", title: "WKB", parent_id: "c" }] });
    await expect(createNode(s, { title: "x", parentId: "d" })).rejects.toThrow("Neutrinos cannot hold other particles");
  });
  it("trims and rejects blank titles", async () => {
    await expect(createNode(sb(), { title: "   " })).rejects.toThrow(/title/i);
  });
});

describe("listChildren / ancestors", () => {
  const tree = () =>
    sb({
      nodes: [
        { id: "f", level: "field", title: "Physics", parent_id: null },
        { id: "t2", level: "topic", title: "Thermo", parent_id: "f" },
        { id: "t1", level: "topic", title: "Quantum", parent_id: "f" },
        { id: "c", level: "concept", title: "Tunneling", parent_id: "t1" },
      ],
    });
  it("lists fields at the root, ordered by title", async () => {
    expect((await listChildren(tree(), null)).map((n) => n.id)).toEqual(["f"]);
    expect((await listChildren(tree(), "f")).map((n) => n.title)).toEqual(["Quantum", "Thermo"]);
  });
  it("returns ancestors root-first", async () => {
    const { node, ancestors } = await getNodeWithAncestors(tree(), "c");
    expect(node.title).toBe("Tunneling");
    expect(ancestors.map((a) => a.id)).toEqual(["f", "t1"]);
  });
});

describe("deleteNode", () => {
  const family = () =>
    fakeSupabase({
      nodes: [
        { id: "f", title: "Physics", level: "field", parent_id: null },
        { id: "t", title: "QM", level: "topic", parent_id: "f" },
        { id: "c", title: "Spin", level: "concept", parent_id: "t" },
        { id: "other", title: "Maths", level: "field", parent_id: null },
      ],
      notes: [{ id: "n1", node_id: "c" }],
      files: [{ id: "a", node_id: null, note_id: "n1", bucket: "r2", key: "o/a.pdf" }],
    }, [], { note_referencing_file: () => null });
  it("says everything that would go", async () =>
    expect(await whatGoes(family() as never, "f")).toMatchObject({ title: "Physics", inside: [{ id: "t" }, { id: "c" }] }));
  it("deletes what's inside too, files and all, and nothing else", async () => {
    h.deleted.length = 0;
    const fake = family();
    await deleteNode(fake as never, "f", ["t", "c"]);
    expect(fake.db().nodes.map((n) => n.id)).toEqual(["other"]);
    expect(h.deleted).toEqual(["r2:o/a.pdf"]);
  });
  it("touches nothing when something inside wasn't agreed to", async () => {
    h.deleted.length = 0;
    const fake = family();
    await expect(deleteNode(fake as never, "f", ["t"])).rejects.toThrow("Something new is inside it");
    expect(fake.db().nodes).toHaveLength(4);
    expect(h.deleted).toEqual([]);
  });
  it("deletes stored objects of the node and its notes before the rows", async () => {
    h.deleted.length = 0;
    const fake = fakeSupabase({
      nodes: [{ id: "c", level: "concept", parent_id: "t" }],
      notes: [{ id: "n1", node_id: "c" }],
      files: [
        { id: "a", node_id: "c", note_id: null, bucket: "r2", key: "o/a.pdf" },
        { id: "b", node_id: null, note_id: "n1", bucket: "supabase", key: "o/b.png" },
        { id: "z", node_id: "other", note_id: null, bucket: "r2", key: "o/z.pdf" },
      ],
    }, [], { note_referencing_file: () => null });
    await deleteNode(fake as never, "c");
    expect(h.deleted.sort()).toEqual(["r2:o/a.pdf", "supabase:o/b.png"]);
    expect(fake.db().files.map((f) => f.id)).toEqual(["z"]);
    expect(fake.db().nodes).toHaveLength(0);
  });
});

describe("createParticle", () => {
  const tree = () => sb({ nodes: [{ id: "f", level: "field", title: "Physics", parent_id: null }, { id: "t", level: "topic", title: "QM", parent_id: "f" }] });
  it("keeps a field's description and colour", async () => {
    const n = await createParticle(tree(), { title: "Maths", parentId: null, kind: "field", description: " Numbers ", colour: "#0B7895" });
    expect(n).toMatchObject({ level: "field", description: "Numbers", colour: "#0B7895" });
  });
  it("ignores a colour on anything but a field", async () => {
    expect((await createParticle(tree(), { title: "Spin", parentId: "f", kind: "hadron", colour: "#0B7895" })).colour).toBeNull();
  });
  it("makes a lepton straight under a field", async () => {
    expect((await createParticle(tree(), { title: "ħ", parentId: "f", kind: "lepton" })).level).toBe("concept");
  });
  it("pins a particle placed at a spot", async () => {
    expect(await createParticle(tree(), { title: "Spin", parentId: "f", kind: "hadron", x: 3, y: 4 })).toMatchObject({ x: 3, y: 4, pinned: true });
  });
  it("refuses a kind that can't go there", async () => {
    await expect(createParticle(tree(), { title: "x", parentId: "t", kind: "lepton" })).rejects.toThrow("A lepton can't go there");
  });
  it("says so when the parent is gone", async () => {
    await expect(createParticle(tree(), { title: "x", parentId: "gone", kind: "quark" })).rejects.toThrow("That particle no longer exists");
  });
});

describe("updateNode", () => {
  it("trims a description and clears an empty one", async () => {
    const s = sb({ nodes: [{ id: "f", level: "field", title: "Physics", parent_id: null, description: "old" }] });
    await updateNode(s, "f", { description: "  new  " });
    await updateNode(s, "f", { hidden: true });
    const row = async () => ((await (s as never as { from(t: string): { select(): { eq(c: string, v: string): { single(): Promise<{ data: Record<string, unknown> }> } } } }).from("nodes").select().eq("id", "f").single()).data);
    expect(await row()).toMatchObject({ description: "new", hidden: true });
    await updateNode(s, "f", { description: "   " });
    expect((await row()).description).toBeNull();
  });
  it("stores a trimmed symbol and clears a blank one", async () => {
    const f = fakeSupabase({ nodes: [{ id: "q", level: "concept", title: "Planck", parent_id: "f" }] });
    await updateNode(f as never, "q", { symbol: "  \\hbar " });
    expect(f.db().nodes[0].symbol).toBe("\\hbar");
    await updateNode(f as never, "q", { symbol: "  " });
    expect(f.db().nodes[0].symbol).toBeNull();
    await expect(updateNode(f as never, "q", { symbol: "x".repeat(17) })).rejects.toThrow("A symbol is at most 16 characters");
  });
  it("takes a field colour like #rrggbb, or none", async () => {
    const f = fakeSupabase({ nodes: [{ id: "f", level: "field", title: "Physics", parent_id: null }] });
    await expect(updateNode(f as never, "f", { colour: "red" })).rejects.toThrow("Pick a colour like #4FC3E0");
    await updateNode(f as never, "f", { colour: "#a1B2c3" });
    expect(f.db().nodes[0].colour).toBe("#a1B2c3");
    await updateNode(f as never, "f", { colour: null });
    expect(f.db().nodes[0].colour).toBeNull();
  });
});

describe("a neutrino under a hadron", () => {
  it("can be created", async () => {
    const f = fakeSupabase({ nodes: [{ id: "h", level: "topic", title: "Spin", parent_id: "f" }] });
    const n = await createParticle(f as never, { title: "Up", parentId: "h", kind: "neutrino" });
    expect(n).toMatchObject({ level: "detail", parent_id: "h" });
  });
});

describe("a field's fonts", () => {
  it("saves one from the list and refuses anything else", async () => {
    const fake = fakeSupabase({ nodes: [{ id: "f", level: "field", parent_id: null }] });
    await updateNode(fake as never, "f", { font: "book" });
    expect(fake.db().nodes[0].font).toBe("book");
    await expect(updateNode(fake as never, "f", { font: "wingdings" as never })).rejects.toThrow("no such font");
  });
});
