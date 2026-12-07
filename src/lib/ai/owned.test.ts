import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "../../../test/fakes/supabase";

vi.mock("@/lib/storage", () => ({ deleteObject: vi.fn(), presignDownload: vi.fn() }));
import { searchLinkTargets } from "@/lib/notes";
import { ownedClient } from "./owned";
import { markProcessed, suggestLinks, suggestPages } from "./suggest";
import { getPageTool, listPagesTool, readFileTool } from "./tools";

const A = "owner-a";
const B = "owner-b";
const TABLES = ["nodes", "notes", "files", "links", "suggestions"];
const text = (s: string) => [{ id: "p1", type: "paragraph", props: {}, content: [{ type: "text", text: s, styles: {} }], children: [] }];

let world: ReturnType<typeof fakeSupabase>;
let sb: SupabaseClient;
let rpcArgs: unknown[];

beforeEach(() => {
  const of = (o: string, name: string) => ({
    node: { id: `${o}-topic`, owner_id: o, title: `${name} secrets`, level: "topic", parent_id: null },
    note: { id: `${o}-note`, owner_id: o, node_id: `${o}-topic`, content: text("spin"), plain_text: "spin", updated_at: "2026-12-04", ai_processed_at: null },
    file: { id: `${o}-file`, owner_id: o, note_id: `${o}-note`, original_name: `${name}.pdf`, mime: "application/pdf", bucket: "r2", key: `${o}/k` },
    link: { id: `${o}-link`, owner_id: o, source_id: `${o}-topic`, target_id: "x", type_id: "M", status: "approved" },
    idea: { id: `${o}-idea`, owner_id: o, kind: "new_page", payload: { title: `${name} idea` } },
  });
  const [a, b] = [of(A, "Alice"), of(B, "Bob")];
  rpcArgs = [];
  world = fakeSupabase(
    { nodes: [a.node, b.node], notes: [a.note, b.note], files: [a.file, b.file], links: [a.link, b.link], suggestions: [a.idea, b.idea], link_types: [{ id: "M", name: "mentions" }] },
    [],
    { search_headings: (args) => (rpcArgs.push(args), []) },
  );
  sb = ownedClient(world as never, B);
});

describe.each(TABLES)("%s", (table) => {
  it("reads only the owner's rows", async () => {
    const { data } = await sb.from(table).select("*");
    expect(data!.map((r) => r.owner_id)).toEqual([B]);
  });
  it("changes only the owner's rows", async () => {
    await sb.from(table).update({ touched: true }).in("owner_id", [A, B]);
    expect(world.db()[table].map((r) => !!r.touched)).toEqual([false, true]);
  });
  it("deletes only the owner's rows", async () => {
    await sb.from(table).delete().in("owner_id", [A, B]);
    expect(world.db()[table].map((r) => r.owner_id)).toEqual([A]);
  });
  it("adds rows as the owner, whoever they claim to be", async () => {
    await sb.from(table).insert({ id: "new", owner_id: A });
    await sb.from(table).insert([{ id: "new2" }]);
    expect(world.db()[table].slice(2).map((r) => r.owner_id)).toEqual([B, B]);
  });
});

describe("anything else", () => {
  it("link types are read by everyone, changed by nobody", async () => {
    expect((await sb.from("link_types").select("*")).data).toHaveLength(1);
    expect(() => sb.from("link_types").insert({ name: "x" })).toThrow();
    expect(() => sb.from("link_types").update({ name: "x" })).toThrow();
    expect(() => sb.from("link_types").delete()).toThrow();
  });
  it("refuses upserts, which could overwrite someone else's row", () => expect(() => sb.from("notes").upsert({})).toThrow());
  it("refuses other tables", () => expect(() => sb.from("mcp_tokens")).toThrow());
  it("refuses the rest of the server's powers", () => {
    expect(sb.auth).toBeUndefined();
    expect(sb.storage).toBeUndefined();
  });
  it("limits heading search to the owner, and refuses other database functions", async () => {
    await sb.rpc("search_headings", { q: "x", for_owner: A });
    expect(rpcArgs).toEqual([{ q: "x", for_owner: B }]);
    expect(() => sb.rpc("note_referencing_file", {})).toThrow();
  });
});

describe("the connector's tools, given someone else's ids", () => {
  it("get_page refuses", () => expect(getPageTool(sb, { page_id: `${A}-topic` })).rejects.toThrow(/No particle/));
  it("read_file refuses", async () => {
    const extract = vi.fn();
    await expect(readFileTool(sb, { file_id: `${A}-file` }, extract)).rejects.toThrow(/No file/);
    expect(extract).not.toHaveBeenCalled();
  });
  it("suggest_links refuses their page, and their page as a target", async () => {
    await expect(suggestLinks(sb, B, `${A}-topic`, [])).rejects.toThrow(/Unknown/);
    const r = await suggestLinks(sb, B, `${B}-topic`, [{ phrase: "spin", targetId: `${A}-topic`, rationale: "" }]);
    expect(r[0].result).toBe("unknown target page");
  });
  it("suggest_pages refuses their page as a parent", async () => {
    const r = await suggestPages(sb, B, [{ title: "T", parentId: `${A}-topic`, rationale: "" }]);
    expect(r[0].result).toBe("unknown parent page");
  });
  it("suggest_pages is not put off by someone else's page of the same name", async () => {
    const r = await suggestPages(sb, B, [{ title: "Alice secrets", parentId: null, rationale: "" }]);
    expect(r[0].result).toBe("added");
  });
  it("mark_processed leaves their page alone", async () => {
    await markProcessed(sb, [`${A}-topic`, `${B}-topic`]);
    expect(world.db().notes.map((n) => !!n.ai_processed_at)).toEqual([false, true]);
  });
  it("list_pages and search_pages show only the owner's", async () => {
    expect(await listPagesTool(sb, {})).not.toContain("Alice");
    expect(await listPagesTool(sb, {})).toContain("Bob secrets");
    expect((await searchLinkTargets(sb, "secrets")).map((h) => h.nodeTitle)).toEqual(["Bob secrets"]);
  });
});
