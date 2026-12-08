import type { SupabaseClient } from "@supabase/supabase-js";
import { toPlainText } from "@/components/editor/plain-text";
import { childLevel } from "@/lib/levels";
import { createNode } from "@/lib/nodes";
import { saveNote } from "@/lib/notes";
import type { GraphNode, NodeLevel } from "@/lib/types";
import { findPhrase, sentenceAround, wrapPhrase } from "./wrap";

type Node = { id: string; title: string; level: NodeLevel; parent_id: string | null };
type Evidence = { phrase?: string; blockId?: string; targetBlockId?: string };

export type LinkIdea = { phrase: string; blockId?: string; targetId: string; targetBlockId?: string; rationale: string };
export type PageIdea = { title: string; parentId: string | null; rationale: string };

async function mentionsTypeId(sb: SupabaseClient): Promise<string> {
  const { data, error } = await sb.from("link_types").select("id").eq("name", "mentions").maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Link type 'mentions' is missing; run migrations");
  return (data as { id: string }).id;
}

async function pageContent(sb: SupabaseClient, nodeId: string) {
  const { data, error } = await sb.from("notes").select("id, content").eq("node_id", nodeId).maybeSingle();
  if (error) throw error;
  return data as { id: string; content: unknown[] } | null;
}

async function nodesById(sb: SupabaseClient, ids: string[]): Promise<Map<string, Node>> {
  if (!ids.length) return new Map();
  const { data, error } = await sb.from("nodes").select("id, title, level, parent_id").in("id", [...new Set(ids)]);
  if (error) throw error;
  return new Map(((data ?? []) as Node[]).map((n) => [n.id, n]));
}

/** Claude's in-text link ideas for one page → `links` rows with status "suggested" (never approved). */
export async function suggestLinks(sb: SupabaseClient, ownerId: string, sourceId: string, ideas: LinkIdea[]) {
  const typeId = await mentionsTypeId(sb);
  const page = await pageContent(sb, sourceId);
  const known = await nodesById(sb, [sourceId, ...ideas.map((i) => i.targetId)]);
  if (!known.has(sourceId)) throw new Error("Unknown particle");
  const { data: rows, error } = await sb.from("links").select("target_id").eq("source_id", sourceId).eq("type_id", typeId);
  if (error) throw error;
  const taken = new Set(((rows ?? []) as { target_id: string }[]).map((r) => r.target_id));

  const results: { phrase: string; result: string }[] = [];
  for (const idea of ideas) {
    let result = "added";
    if (idea.targetId === sourceId) result = "cannot link a page to itself";
    else if (!known.has(idea.targetId)) result = "unknown target page";
    else if (!page || !findPhrase(page.content as never, idea.phrase)) result = "phrase not in page";
    else if (taken.has(idea.targetId)) result = "already suggested, approved or rejected";
    else {
      const { error: insErr } = await sb.from("links").insert({
        owner_id: ownerId,
        source_id: sourceId,
        target_id: idea.targetId,
        type_id: typeId,
        status: "suggested",
        origin: "ai",
        rationale: idea.rationale,
        evidence: { phrase: idea.phrase, blockId: idea.blockId ?? "", targetBlockId: idea.targetBlockId ?? "" },
      });
      if (insErr) throw insErr;
      taken.add(idea.targetId);
    }
    results.push({ phrase: idea.phrase, result });
  }
  return results;
}

/** Claude's ideas for new pages → `suggestions` rows (kind new_page), never real pages. */
export async function suggestPages(sb: SupabaseClient, ownerId: string, ideas: PageIdea[]) {
  const parents = await nodesById(sb, ideas.flatMap((i) => (i.parentId ? [i.parentId] : [])));
  const results: { title: string; result: string }[] = [];
  for (const idea of ideas) {
    const title = idea.title.trim();
    const parent = idea.parentId ? parents.get(idea.parentId) : null;
    let result = "added";
    if (!title) result = "a title is required";
    else if (idea.parentId && !parent) result = "unknown parent page";
    else if (parent && !childLevel(parent.level)) result = "details cannot have pages inside them";
    else {
      const { data: earlier, error: sErr } = await sb.from("suggestions").select("payload").eq("kind", "new_page");
      if (sErr) throw sErr;
      const seen = ((earlier ?? []) as { payload: { title?: string; parentId?: string | null } }[]).some(
        (e) => (e.payload.title ?? "").trim().toLowerCase() === title.toLowerCase() && (e.payload.parentId ?? null) === (idea.parentId ?? null),
      );
      let q = sb.from("nodes").select("id").ilike("title", title);
      q = idea.parentId ? q.eq("parent_id", idea.parentId) : q.is("parent_id", null);
      const { data: dupes, error } = await q;
      if (error) throw error;
      if (seen) result = "already suggested, accepted or rejected";
      else if (dupes?.length) result = "a page with this title already exists there";
      else {
        const level: NodeLevel = parent ? childLevel(parent.level)! : "field";
        const { error: insErr } = await sb.from("suggestions").insert({
          owner_id: ownerId,
          kind: "new_page",
          status: "pending",
          payload: { title, parentId: idea.parentId ?? null, level, rationale: idea.rationale },
        });
        if (insErr) throw insErr;
      }
    }
    results.push({ title, result });
  }
  return results;
}

export type PendingLink = {
  id: string;
  sourceId: string;
  sourceTitle: string;
  targetId: string;
  targetTitle: string;
  phrase: string;
  blockId: string;
  targetBlockId: string;
  rationale: string;
  stillThere: boolean;
  /** The words, in the sentence they come from. */
  sentence: { before: string; phrase: string; after: string };
};
export type PendingPage = { id: string; title: string; parentId: string | null; parentTitle: string | null; level: NodeLevel; rationale: string };

/** Everything waiting for the user's yes or no. Optionally only for one page. */
export async function listPending(sb: SupabaseClient, sourceId?: string): Promise<{ links: PendingLink[]; pages: PendingPage[] }> {
  let lq = sb.from("links").select("id, source_id, target_id, rationale, evidence").eq("status", "suggested");
  if (sourceId) lq = lq.eq("source_id", sourceId);
  const [{ data: linkRows, error: lErr }, { data: pageRows, error: pErr }] = await Promise.all([
    lq,
    sourceId ? Promise.resolve({ data: [], error: null }) : sb.from("suggestions").select("id, payload").eq("kind", "new_page").eq("status", "pending"),
  ]);
  if (lErr) throw lErr;
  if (pErr) throw pErr;
  const links = (linkRows ?? []) as { id: string; source_id: string; target_id: string; rationale: string | null; evidence: Evidence | null }[];
  const pages = (pageRows ?? []) as { id: string; payload: { title: string; parentId: string | null; level: NodeLevel; rationale?: string } }[];
  const titles = await nodesById(sb, [...links.flatMap((l) => [l.source_id, l.target_id]), ...pages.flatMap((p) => (p.payload.parentId ? [p.payload.parentId] : []))]);

  const contents = new Map<string, unknown[]>();
  for (const id of new Set(links.map((l) => l.source_id))) contents.set(id, ((await pageContent(sb, id))?.content ?? []) as unknown[]);

  return {
    links: links
      .filter((l) => titles.has(l.source_id) && titles.has(l.target_id))
      .map((l) => ({
        id: l.id,
        sourceId: l.source_id,
        sourceTitle: titles.get(l.source_id)!.title,
        targetId: l.target_id,
        targetTitle: titles.get(l.target_id)!.title,
        phrase: l.evidence?.phrase ?? "",
        blockId: l.evidence?.blockId ?? "",
        targetBlockId: l.evidence?.targetBlockId ?? "",
        rationale: l.rationale ?? "",
        stillThere: findPhrase(contents.get(l.source_id) as never, l.evidence?.phrase ?? ""),
        sentence: sentenceAround(contents.get(l.source_id) as never, l.evidence?.blockId || null, l.evidence?.phrase ?? ""),
      })),
    pages: pages.map((p) => ({
      id: p.id,
      title: p.payload.title,
      parentId: p.payload.parentId,
      parentTitle: p.payload.parentId ? (titles.get(p.payload.parentId)?.title ?? null) : null,
      level: p.payload.level,
      rationale: p.payload.rationale ?? "",
    })),
  };
}

/** Accept from the Review page: put the link into the stored page text; saving approves the row. */
export async function acceptLinkOnServer(sb: SupabaseClient, linkId: string): Promise<void> {
  const { data, error } = await sb.from("links").select("id, source_id, target_id, status, evidence").eq("id", linkId).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("That suggestion no longer exists");
  const link = data as { source_id: string; target_id: string; status: string; evidence: Evidence | null };
  if (link.status !== "suggested") throw new Error(`That suggestion was already ${link.status}`);
  const page = await pageContent(sb, link.source_id);
  const target = (await nodesById(sb, [link.target_id])).get(link.target_id);
  if (!page || !target) throw new Error("That particle no longer exists");
  const ev = link.evidence ?? {};
  const next = wrapPhrase(page.content as never, ev.blockId || null, ev.phrase ?? "", {
    targetId: link.target_id,
    targetBlockId: ev.targetBlockId ?? "",
    label: target.title,
  });
  if (!next) throw new Error("The phrase is no longer in the particle's text; reject this suggestion instead");
  await saveNote(sb, page.id, next, toPlainText(next as never));
}

export async function rejectLink(sb: SupabaseClient, linkId: string): Promise<void> {
  const { error } = await sb.from("links").update({ status: "rejected" }).eq("id", linkId).eq("status", "suggested");
  if (error) throw error;
}

export async function acceptPage(sb: SupabaseClient, suggestionId: string): Promise<GraphNode> {
  const { data, error } = await sb.from("suggestions").select("id, status, payload").eq("id", suggestionId).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("That suggestion no longer exists");
  const row = data as { status: string; payload: { title: string; parentId: string | null } };
  if (row.status !== "pending") throw new Error(`That suggestion was already ${row.status}`);
  const { title, parentId } = row.payload;
  let node: GraphNode;
  try {
    node = await createNode(sb, { title, parentId });
  } catch (e) {
    if (e instanceof Error && e.message === "That particle no longer exists") throw new Error("Its parent particle was deleted; reject this suggestion");
    throw e;
  }
  const { error: upErr } = await sb.from("suggestions").update({ status: "approved" }).eq("id", suggestionId);
  if (upErr) throw upErr;
  return node;
}

export async function rejectPage(sb: SupabaseClient, suggestionId: string): Promise<void> {
  const { error } = await sb.from("suggestions").update({ status: "rejected" }).eq("id", suggestionId);
  if (error) throw error;
}

/** Remember which pages Claude has gone through, so "needs review" only lists newer edits. */
export async function markProcessed(sb: SupabaseClient, nodeIds: string[]): Promise<void> {
  if (!nodeIds.length) return;
  const { error } = await sb.from("notes").update({ ai_processed_at: new Date().toISOString() }).in("node_id", nodeIds);
  if (error) throw error;
}
