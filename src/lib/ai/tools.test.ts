import { describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "../../../test/fakes/supabase";

vi.mock("@/lib/storage", () => ({ deleteObject: vi.fn(), presignDownload: vi.fn() }));
import { blockTexts, getPageTool, listPagesTool, readFileTool } from "./tools";

const para = (id: string, text: string, children: unknown[] = []) => ({ id, type: "paragraph", props: {}, content: [{ type: "text", text, styles: {} }], children });

const world = () =>
  fakeSupabase({
    nodes: [
      { id: "P", title: "Physics", level: "field", parent_id: null },
      { id: "Q", title: "QM", level: "topic", parent_id: "P" },
      { id: "T", title: "Tunneling", level: "concept", parent_id: "Q" },
    ],
    notes: [
      { id: "nQ", node_id: "Q", content: [para("b1", "Wavefunctions.")], plain_text: "Wavefunctions.", updated_at: "2026-12-04T10:00:00Z", ai_processed_at: "2026-12-04T11:00:00Z" },
      { id: "nT", node_id: "T", content: [para("b2", "Barrier.", [para("b3", "WKB")])], plain_text: "Barrier. WKB", updated_at: "2026-12-04T12:00:00Z", ai_processed_at: null },
    ],
    files: [{ id: "F", note_id: "nT", original_name: "lecture.pdf", mime: "application/pdf", bucket: "r2", key: "k" }],
    links: [],
    link_types: [{ id: "M", name: "mentions" }],
    suggestions: [],
  });

describe("blockTexts", () => {
  it("lists every block (nested too) with its id and text", () => {
    expect(blockTexts([para("b2", "Barrier.", [para("b3", "WKB")])] as never)).toEqual([
      { block_id: "b2", type: "paragraph", text: "Barrier." },
      { block_id: "b3", type: "paragraph", text: "WKB" },
    ]);
  });
});

describe("list_pages", () => {
  it("shows the tree with paths, and which pages changed since Claude last looked", async () => {
    const out = await listPagesTool(world() as never, { needs_review_only: false });
    expect(out).toContain("P | field | Physics");
    expect(out).toContain("T | concept | Physics › QM › Tunneling | needs review");
    expect(out).not.toContain("QM | needs review");
    const only = await listPagesTool(world() as never, { needs_review_only: true });
    expect(only).toContain("Tunneling");
    expect(only).not.toContain("| topic |");
  });
});

describe("get_page", () => {
  it("returns path, blocks with ids, and attached files", async () => {
    const out = JSON.parse(await getPageTool(world() as never, { page_id: "T" }));
    expect(out.path).toBe("Physics › QM › Tunneling");
    expect(out.blocks.map((b: { block_id: string }) => b.block_id)).toEqual(["b2", "b3"]);
    expect(out.files).toEqual([{ file_id: "F", name: "lecture.pdf", mime: "application/pdf" }]);
  });
  it("says so for an unknown page", async () => {
    await expect(getPageTool(world() as never, { page_id: "nope" })).rejects.toThrow(/No particle/);
  });
});

describe("read_file", () => {
  it("returns the text of the requested PDF pages", async () => {
    const extract = vi.fn(async () => ["page one text", "page two text", "page three"]);
    const out = await readFileTool(world() as never, { file_id: "F", from_page: 2, to_page: 3 }, extract);
    expect(out).toContain("lecture.pdf — pages 2–3 of 3");
    expect(out).toContain("[page 2]\npage two text");
    expect(out).not.toContain("page one");
  });
  it("explains scanned PDFs with no text", async () => {
    const out = await readFileTool(world() as never, { file_id: "F" }, async () => ["", ""]);
    expect(out).toMatch(/no text layer/);
  });
});
