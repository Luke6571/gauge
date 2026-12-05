import type { SupabaseClient } from "@supabase/supabase-js";
import type { NodeLevel } from "./types";

export type ExtractedLink = { targetId: string; targetBlockId: string; text: string; blockId: string };

type Inline = { type?: string; text?: string; props?: Record<string, unknown>; content?: unknown };
type BlockLike = { id?: string; content?: unknown; children?: BlockLike[] };

function textOf(items: unknown): string {
  return Array.isArray(items) ? items.map((i: Inline) => (i.type === "text" ? i.text ?? "" : textOf(i.content))).join("") : "";
}

/** All inline-content arrays of a block: plain content, or every cell of a table. */
function inlineGroups(content: unknown): Inline[][] {
  if (Array.isArray(content)) return [content as Inline[]];
  const rows = (content as { rows?: { cells: unknown[] }[] } | undefined)?.rows;
  if (!rows) return [];
  return rows.flatMap((r) =>
    r.cells.map((c) => (Array.isArray(c) ? (c as Inline[]) : (((c as { content?: Inline[] }).content ?? []) as Inline[]))),
  );
}

/** In-text page links in document order; first occurrence per target wins. */
export function extractLinks(content: unknown[]): ExtractedLink[] {
  const out: ExtractedLink[] = [];
  const seen = new Set<string>();
  const walk = (blocks: BlockLike[]) => {
    for (const b of blocks) {
      for (const group of inlineGroups(b.content)) {
        for (const item of group) {
          if (item.type !== "nodeLink") continue;
          const targetId = String(item.props?.targetId ?? "");
          if (!targetId || seen.has(targetId)) continue;
          seen.add(targetId);
          out.push({
            targetId,
            targetBlockId: String(item.props?.targetBlockId ?? ""),
            text: textOf(item.content) || String(item.props?.label ?? ""),
            blockId: String(b.id ?? ""),
          });
        }
      }
      if (b.children?.length) walk(b.children);
    }
  };
  walk(content as BlockLike[]);
  return out;
}

/**
 * Make the interactions this particle's text makes match its text. Only rows that came from the text
 * are ever removed: hand-made and AI interactions stay. An AI suggestion the user links by hand is
 * approved and becomes a text link.
 */
export async function syncTextLinks(sb: SupabaseClient, sourceId: string, links: ExtractedLink[]): Promise<void> {
  const { data: type, error: typeErr } = await sb.from("link_types").select("id").eq("name", "mentions").maybeSingle();
  if (typeErr) throw typeErr;
  if (!type) throw new Error("Link type 'mentions' is missing; run migrations");
  const typeId = (type as { id: string }).id;

  const { data: existingRows, error } = await sb
    .from("links")
    .select("id, target_id, status, origin")
    .eq("source_id", sourceId)
    .eq("type_id", typeId);
  if (error) throw error;
  const existing = (existingRows ?? []) as { id: string; target_id: string; status: string; origin: string | null }[];

  // Links to pages that were deleted stay visible in the text (struck through) but get no row.
  const candidates = links.filter((l) => l.targetId !== sourceId);
  const { data: alive, error: aliveErr } = candidates.length
    ? await sb.from("nodes").select("id").in("id", candidates.map((l) => l.targetId))
    : { data: [], error: null };
  if (aliveErr) throw aliveErr;
  const aliveIds = new Set(((alive ?? []) as { id: string }[]).map((n) => n.id));
  const wanted = new Map(candidates.filter((l) => aliveIds.has(l.targetId)).map((l) => [l.targetId, l]));

  const fromText = (r: (typeof existing)[number]) => r.status === "approved" && r.origin === "text";
  const stale = existing.filter((r) => fromText(r) && !wanted.has(r.target_id)).map((r) => r.id);
  if (stale.length) {
    const { error: delErr } = await sb.from("links").delete().in("id", stale);
    if (delErr) throw delErr;
  }

  // Particles this one already interacts with by hand or through AI (any direction): the text adds nothing there.
  const others = [...wanted.keys()];
  const [outRows, inRows] = others.length
    ? await Promise.all([
        sb.from("links").select("target_id, origin").eq("source_id", sourceId).eq("status", "approved").in("target_id", others),
        sb.from("links").select("source_id, origin").eq("target_id", sourceId).eq("status", "approved").in("source_id", others),
      ])
    : [{ data: [], error: null }, { data: [], error: null }];
  if (outRows.error) throw outRows.error;
  if (inRows.error) throw inRows.error;
  const joined = new Set([
    ...((outRows.data ?? []) as { target_id: string; origin: string | null }[]).filter((r) => r.origin !== "text").map((r) => r.target_id),
    ...((inRows.data ?? []) as { source_id: string; origin: string | null }[]).filter((r) => r.origin !== "text").map((r) => r.source_id),
  ]);

  for (const [targetId, l] of wanted) {
    if (joined.has(targetId)) continue;
    const evidence = { text: l.text, blockId: l.blockId, targetBlockId: l.targetBlockId };
    const row = existing.find((r) => r.target_id === targetId);
    const { error: writeErr } = row
      ? await sb.from("links").update({ status: "approved", origin: "text", evidence }).eq("id", row.id)
      : await sb.from("links").insert({ source_id: sourceId, target_id: targetId, type_id: typeId, status: "approved", origin: "text", evidence });
    if (writeErr) throw writeErr;
  }
}

/** Which of this document's link targets still exist (others render struck through), and what level each is. */
export async function existingTargets(sb: SupabaseClient, content: unknown[]): Promise<Record<string, { level: NodeLevel }>> {
  const ids = [...new Set(extractLinks(content).map((l) => l.targetId))];
  if (!ids.length) return {};
  const { data, error } = await sb.from("nodes").select("id, level").in("id", ids);
  if (error) throw error;
  return Object.fromEntries(((data ?? []) as { id: string; level: NodeLevel }[]).map((n) => [n.id, { level: n.level }]));
}
