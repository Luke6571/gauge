import { everyRow } from "@/lib/every-row";
import type { SupabaseClient } from "@supabase/supabase-js";
import { toPlainText } from "@/components/editor/plain-text";
import { presignDownload } from "@/lib/storage";
import type { Bucket } from "@/lib/storage/choose-bucket";
import type { NodeLevel } from "@/lib/types";

type Node = { id: string; title: string; level: NodeLevel; parent_id: string | null };
type Block = { id?: string; type?: string; children?: Block[] };

/** Every block of a page (nested ones too), with its id and plain text — what Claude reads. */
export function blockTexts(blocks: Block[]): { block_id: string; type: string; text: string }[] {
  return blocks.flatMap((b) => [
    { block_id: String(b.id ?? ""), type: String(b.type ?? ""), text: toPlainText([{ ...b, children: [] }] as never).trim() },
    ...blockTexts(b.children ?? []),
  ]);
}

async function allNodes(sb: SupabaseClient): Promise<Map<string, Node>> {
  const { data, error } = await everyRow(() => sb.from("nodes").select("id, title, level, parent_id").order("title"));
  if (error) throw error;
  return new Map(((data ?? []) as Node[]).map((n) => [n.id, n]));
}

const pathOf = (nodes: Map<string, Node>, id: string) => {
  const parts: string[] = [];
  let cur = nodes.get(id);
  while (cur && parts.length < 5) {
    parts.unshift(cur.title);
    cur = cur.parent_id ? nodes.get(cur.parent_id) : undefined;
  }
  return parts.join(" › ");
};

/** One line per page: `id | level | path`, plus "needs review" when edited since Claude last went through it. */
export async function listPagesTool(sb: SupabaseClient, args: { needs_review_only?: boolean }): Promise<string> {
  const nodes = await allNodes(sb);
  const { data, error } = await everyRow(() => sb.from("notes").select("node_id, plain_text, updated_at, ai_processed_at"));
  if (error) throw error;
  const notes = new Map(
    ((data ?? []) as { node_id: string; plain_text: string; updated_at: string; ai_processed_at: string | null }[]).map((n) => [n.node_id, n]),
  );
  const lines = [...nodes.values()].flatMap((n) => {
    const note = notes.get(n.id);
    const review = !!note?.plain_text?.trim() && (!note.ai_processed_at || note.updated_at > note.ai_processed_at);
    if (args.needs_review_only && !review) return [];
    return [`${n.id} | ${n.level} | ${pathOf(nodes, n.id)}${review ? " | needs review" : ""}`];
  });
  return lines.length ? lines.join("\n") : args.needs_review_only ? "Nothing new since you last looked." : "No pages yet.";
}

export async function getPageTool(sb: SupabaseClient, args: { page_id: string }): Promise<string> {
  const nodes = await allNodes(sb);
  const node = nodes.get(args.page_id);
  if (!node) throw new Error(`No particle with id ${args.page_id}`);
  const { data: note } = await sb.from("notes").select("id, content").eq("node_id", node.id).maybeSingle();
  const content = ((note as { content?: Block[] } | null)?.content ?? []) as Block[];
  const { data: files } = note
    ? await sb.from("files").select("id, original_name, mime").eq("note_id", (note as { id: string }).id)
    : { data: [] };
  const { data: links } = await sb.from("links").select("target_id, status").eq("source_id", node.id);
  return JSON.stringify(
    {
      page_id: node.id,
      title: node.title,
      level: node.level,
      path: pathOf(nodes, node.id),
      children: [...nodes.values()].filter((n) => n.parent_id === node.id).map((n) => ({ page_id: n.id, title: n.title })),
      blocks: blockTexts(content).filter((b) => b.text || b.type === "pdf" || b.type === "image"),
      files: ((files ?? []) as { id: string; original_name: string; mime: string }[]).map((f) => ({ file_id: f.id, name: f.original_name, mime: f.mime })),
      links_from_here: ((links ?? []) as { target_id: string; status: string }[]).map((l) => ({
        to: nodes.get(l.target_id)?.title ?? l.target_id,
        status: l.status,
      })),
    },
    null,
    1,
  );
}

/** Text of each page of a PDF, from its bytes. */
export async function pdfPageTexts(bytes: Uint8Array): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = pdfjs.getDocument({ data: bytes, useSystemFonts: true });
  const doc = await task.promise;
  const out: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    out.push(tc.items.map((it) => ("str" in it ? it.str : "")).join(" ").replace(/\s+/g, " ").trim());
  }
  await task.destroy();
  return out;
}

async function downloadPages(bucket: Bucket, key: string): Promise<string[]> {
  const res = await fetch(await presignDownload(bucket, key));
  if (!res.ok) throw new Error(`Could not download the file (${res.status})`);
  return pdfPageTexts(new Uint8Array(await res.arrayBuffer()));
}

const MAX_PAGES = 30;

export async function readFileTool(
  sb: SupabaseClient,
  args: { file_id: string; from_page?: number; to_page?: number },
  extract: (bucket: Bucket, key: string) => Promise<string[]> = downloadPages,
): Promise<string> {
  const { data, error } = await sb.from("files").select("id, original_name, mime, bucket, key").eq("id", args.file_id).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error(`No file with id ${args.file_id}`);
  const f = data as { original_name: string; mime: string; bucket: Bucket; key: string };
  if (f.mime !== "application/pdf") return `${f.original_name} is ${f.mime}; only PDFs can be read as text.`;
  const pages = await extract(f.bucket, f.key);
  if (!pages.some((p) => p)) return `${f.original_name} has no text layer (probably a scan), so it can't be read as text yet.`;
  const from = Math.max(1, args.from_page ?? 1);
  const to = Math.min(pages.length, args.to_page ?? from + MAX_PAGES - 1, from + MAX_PAGES - 1);
  const body = pages
    .slice(from - 1, to)
    .map((t, i) => `[page ${from + i}]\n${t}`)
    .join("\n\n");
  const more = to < pages.length ? `\n\n(More: call read_file with from_page ${to + 1}.)` : "";
  return `${f.original_name} — pages ${from}–${to} of ${pages.length}\n\n${body}${more}`;
}
