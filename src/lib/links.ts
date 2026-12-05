import type { SupabaseClient } from "@supabase/supabase-js";
import { kindOf, type ParticleKind } from "./particles";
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
 * Make the interactions this particle's text makes match its text. Words always get their own text row,
 * even where a hand-made or AI interaction joins the pair. Only rows that came from the text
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

  for (const [targetId, l] of wanted) {
    const evidence = { text: l.text, blockId: l.blockId, targetBlockId: l.targetBlockId };
    const row = existing.find((r) => r.target_id === targetId);
    const { error: writeErr } = row
      ? await sb.from("links").update({ status: "approved", origin: "text", evidence }).eq("id", row.id)
      : await sb.from("links").insert({ source_id: sourceId, target_id: targetId, type_id: typeId, status: "approved", origin: "text", evidence });
    if (writeErr) throw writeErr;
  }
}

export type TargetInfo = { level: NodeLevel; kind?: ParticleKind; title?: string; symbol?: string | null; path?: string[] };

type TargetRow = { id: string; level: NodeLevel; title: string; parent_id: string | null; symbol?: string | null };

/**
 * Which of this document's link targets still exist (others render struck through), with what the hover card
 * shows: level, kind, title, symbol, and the titles of the particles it sits in, field first.
 */
export async function existingTargets(sb: SupabaseClient, content: unknown[]): Promise<Record<string, TargetInfo>> {
  const ids = [...new Set(extractLinks(content).map((l) => l.targetId))];
  if (!ids.length) return {};
  const cols = "id, level, title, parent_id, symbol";
  const { data, error } = await sb.from("nodes").select(cols).in("id", ids);
  if (error) throw error;
  const targets = (data ?? []) as TargetRow[];
  // Ancestors, one level at a time (a particle is at most four deep).
  const known = new Map(targets.map((t) => [t.id, t]));
  let next = [...new Set(targets.map((t) => t.parent_id).filter((p): p is string => !!p && !known.has(p)))];
  for (let depth = 0; next.length && depth < 4; depth++) {
    const { data: up, error: upErr } = await sb.from("nodes").select(cols).in("id", next);
    if (upErr) throw upErr;
    for (const r of (up ?? []) as TargetRow[]) known.set(r.id, r);
    next = [...new Set(((up ?? []) as TargetRow[]).map((r) => r.parent_id).filter((p): p is string => !!p && !known.has(p)))];
  }
  return Object.fromEntries(
    targets.map((t) => {
      const path: string[] = [];
      for (let cur = t.parent_id ? known.get(t.parent_id) : undefined; cur; cur = cur.parent_id ? known.get(cur.parent_id) : undefined) path.unshift(cur.title);
      const parentLevel = t.parent_id ? (known.get(t.parent_id)?.level ?? null) : null;
      return [t.id, { level: t.level, kind: kindOf(t.level, parentLevel), title: t.title, symbol: t.symbol ?? null, path }];
    }),
  );
}
