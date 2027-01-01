"use server";

import { everyRow } from "@/lib/every-row";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import * as nodes from "@/lib/nodes";
import type { NodeLevel } from "@/lib/types";
import * as fields from "@/lib/fields";
import * as halflife from "@/lib/halflife";
import * as moves from "@/lib/moves";
import * as tidy from "@/lib/tidy";
import { existingTargets } from "@/lib/links";
import * as interactions from "@/lib/interactions";
import * as notes from "@/lib/notes";
import * as samples from "@/lib/samples";
import { STARTER } from "@/lib/starter";
import * as ai from "@/lib/ai/suggest";

/** Server actions: every one checks the sign-in first. Errors surface as { error } for the UI. */
type Result<T = void> = { ok: true; data: T } | { ok: false; error: string };

async function run<T>(fn: () => Promise<T>, path?: string): Promise<Result<T>> {
  try {
    const data = await fn();
    if (path) revalidatePath(path);
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong" };
  }
}

export async function createNodeAction(title: string, parentId: string | null, level?: NodeLevel) {
  return run(async () => {
    const { supabase } = await requireMember();
    return nodes.createNode(supabase, { title, parentId, level });
  }, parentId ? `/node/${parentId}` : "/");
}

export async function createParticleAction(input: nodes.NewParticle) {
  return run(async () => nodes.createParticle((await requireMember()).supabase, input), "/");
}

export async function updateNodeAction(id: string, patch: nodes.NodePatch) {
  return run(async () => nodes.updateNode((await requireMember()).supabase, id, patch), `/node/${id}`);
}

export async function renameNodeAction(id: string, title: string) {
  return run(async () => nodes.renameNode((await requireMember()).supabase, id, title), `/node/${id}`);
}

/** Deletes a particle and the ones inside it that the user agreed to. */
export async function deleteNodeAction(id: string, agreed: string[]) {
  return run(async () => nodes.deleteNode((await requireMember()).supabase, id, agreed), "/");
}

/** What deleting a particle would take with it. */
export async function insideAction(id: string) {
  return run(async () => nodes.whatGoes((await requireMember()).supabase, id));
}

export async function createNoteAction(nodeId: string) {
  return run(async () => notes.createNote((await requireMember()).supabase, nodeId), `/node/${nodeId}`);
}

/** Also discards the browser's remembered pages (staleTimes): coming back to this one must show what was just saved. */
export async function saveNoteAction(id: string, nodeId: string, content: unknown[], plainText: string, expectedUpdatedAt?: string) {
  return run(async () => notes.saveNote((await requireMember()).supabase, id, content, plainText, expectedUpdatedAt), `/node/${nodeId}`);
}

export async function deleteNoteAction(id: string, nodeId: string) {
  return run(async () => notes.deleteNote((await requireMember()).supabase, id), `/node/${nodeId}`);
}

export async function searchLinkTargetsAction(query: string, excludeId?: string) {
  return run(async () => notes.searchLinkTargets((await requireMember()).supabase, query, excludeId));
}

export async function listAllNodesAction() {
  return run(async () => {
    const { supabase } = await requireMember();
    const { data, error } = await everyRow<import("@/lib/types").GraphNode>(() => supabase.from("nodes").select("id, title, level, parent_id, symbol, colour, font, hidden, sort_order").order("title"));
    if (error) throw error;
    return data ?? [];
  });
}

/** ⌘K: notes that say these words. */
export async function searchInNotesAction(query: string) {
  return run(async () => notes.searchInNotes((await requireMember()).supabase, query));
}

/** The start of a note, for its preview. */
export async function glimpseAction(id: string) {
  return run(async () => notes.glimpse((await requireMember()).supabase, id));
}

export async function savePositionsAction(rows: import("@/lib/map/positions").PositionRow[]) {
  const { savePositions } = await import("@/lib/map/positions");
  return run(async () => savePositions((await requireMember()).supabase, rows));
}

// AI suggestions (made by Claude through the private connector): the user says yes or no here.
export async function acceptLinkAction(id: string) {
  return run(async () => ai.acceptLinkOnServer((await requireMember()).supabase, id), "/review");
}

export async function rejectLinkAction(id: string) {
  return run(async () => ai.rejectLink((await requireMember()).supabase, id), "/review");
}

export async function acceptPageAction(id: string) {
  return run(async () => ai.acceptPage((await requireMember()).supabase, id), "/review");
}

export async function rejectPageAction(id: string) {
  return run(async () => ai.rejectPage((await requireMember()).supabase, id), "/review");
}

/** Delete the note a field kept from before fields became folders (its files go too, as with any note). */
export async function deleteLegacyFieldNoteAction(fieldId: string) {
  return run(async () => {
    await fields.deleteLegacyFieldNote((await requireMember()).supabase, fieldId);
  }, `/node/${fieldId}`);
}

export async function hasSamplesAction() {
  return run(async () => samples.hasSamples((await requireMember()).supabase));
}

export async function loadSamplesAction() {
  return run(async () => {
    const { supabase, isAdmin } = await requireMember();
    return samples.loadSamples(supabase, isAdmin ? samples.SAMPLE : STARTER);
  }, "/");
}

export async function removeSamplesAction() {
  return run(async () => samples.removeSamples((await requireMember()).supabase), "/");
}

export async function listInteractionsAction(nodeId: string) {
  return run(async () => interactions.listInteractions((await requireMember()).supabase, nodeId));
}

export async function exciteAction(id: string) {
  return run(async () => {
    const state = await halflife.exciteParticle((await requireMember()).supabase, id);
    revalidatePath("/map");
    revalidatePath(`/node/${id}`);
    return state;
  }, "/");
}

export async function moveAction(id: string, move: moves.Move, targetId?: string) {
  return run(async () => {
    const { supabase } = await requireMember();
    let record: import("@/lib/undo").UndoRecord;
    if (move === "deconfine") record = await moves.deconfine(supabase, id);
    else if (move === "hadronize") record = await moves.hadronize(supabase, id);
    else if (!targetId) throw new Error("Pick where it goes");
    else if (move === "confine") record = await moves.confine(supabase, id, targetId);
    else record = await moves.tunnel(supabase, id, targetId);
    revalidatePath("/map");
    revalidatePath(`/node/${id}`);
    if (targetId) revalidatePath(`/node/${targetId}`);
    return record;
  }, "/");
}

/** A sidebar drop: inside `parentId`, before `beforeId` (null: at the end). Returns what changed, for ⌘Z. */
export async function placeAction(id: string, parentId: string, beforeId: string | null, expect: import("@/lib/particles").ParticleKind) {
  return run(async () => {
    const record = await moves.place((await requireMember()).supabase, id, parentId, beforeId, expect);
    revalidatePath("/map");
    return record;
  }, "/");
}

/** ⌘Z: put a move back, if nothing it touched has moved since. */
export async function undoAction(record: import("@/lib/undo").UndoRecord) {
  return run(async () => {
    const { restore } = await import("@/lib/undo");
    await restore((await requireMember()).supabase, record);
    revalidatePath("/map");
  }, "/");
}

export async function moveTargetsAction(id: string, move: "confine" | "tunnel") {
  return run(async () => moves.moveTargets((await requireMember()).supabase, id, move));
}

export async function reorderAction(parentId: string, ids: string[]) {
  return run(async () => {
    await nodes.setOrder((await requireMember()).supabase, parentId, ids);
    revalidatePath("/map");
    revalidatePath(`/node/${parentId}`);
  }, "/");
}

// One-off tidy-up: every interaction comes from words.
export async function turnIntoWordsAction(ids: string[]) {
  return run(async () => tidy.turnIntoWords((await requireMember()).supabase, ids), "/");
}

export async function deleteHandMadeAction(ids: string[]) {
  return run(async () => tidy.deleteHandMade((await requireMember()).supabase, ids), "/");
}

export async function tidyTextAction() {
  return run(async () => {
    const { supabase } = await requireMember();
    await tidy.unlinkFieldWords(supabase);
    await tidy.attachWordlessNeutrinos(supabase);
  }, "/");
}

export async function searchHadronsAction(query: string) {
  return run(async () => {
    const { supabase } = await requireMember();
    let q = supabase.from("nodes").select("id, title, parent_id").eq("level", "topic").order("title").limit(20);
    const clean = query.trim().replace(/[%_]/g, "");
    if (clean) q = q.ilike("title", `%${clean}%`);
    const { data, error } = await q;
    if (error) throw error;
    const list = (data ?? []) as { id: string; title: string; parent_id: string | null }[];
    // Which field each is in, so a same-name hadron elsewhere isn't picked by mistake.
    const parents = [...new Set(list.map((h) => h.parent_id).filter((p): p is string => !!p))];
    const { data: fields, error: e2 } = parents.length ? await supabase.from("nodes").select("id, title").in("id", parents) : { data: [], error: null };
    if (e2) throw e2;
    const title = new Map(((fields ?? []) as { id: string; title: string }[]).map((f) => [f.id, f.title]));
    return list.map((h) => ({ id: h.id, title: h.title, field: (h.parent_id && title.get(h.parent_id)) || "" }));
  });
}

/** Interact → Create: make the particle the highlighted words will point at (a quark may need a new hadron first). */
export async function createForInteractAction(here: import("@/components/editor/link-picker").Here, req: import("@/components/editor/link-picker").CreateRequest) {
  return run(async () => {
    const { supabase } = await requireMember();
    let made;
    if (req.kind === "quark") {
      const hadronId =
        "id" in req.hadron ? req.hadron.id : (await nodes.createParticle(supabase, { title: req.hadron.newTitle, parentId: here.fieldId, kind: "hadron" })).id;
      made = await nodes.createParticle(supabase, { title: req.name, parentId: hadronId, kind: "quark" });
    } else if (req.kind === "neutrino") {
      made = await nodes.createParticle(supabase, { title: req.name, parentId: here.neutrinoParentId, kind: "neutrino" });
    } else {
      made = await nodes.createParticle(supabase, { title: req.name, parentId: here.fieldId, kind: "lepton" });
    }
    revalidatePath("/map");
    return { nodeId: made.id, nodeTitle: made.title, level: made.level, blockId: "", heading: "" };
  }, "/");
}

/** Everything the side peek shows for a neutrino: its name, symbol, note and interactions. */
export async function peekAction(id: string) {
  return run(async () => {
    const { supabase } = await requireMember();
    const { node, ancestors } = await nodes.getNodeWithAncestors(supabase, id);
    if (node.level !== "detail") throw new Error("Only neutrinos open beside the text");
    const parent = ancestors.at(-1);
    const [page, list] = await Promise.all([notes.getPage(supabase, id), interactions.listInteractions(supabase, id)]);
    const existing = await existingTargets(supabase, page.content);
    const here: import("@/components/editor/link-picker").Here = {
      id,
      kind: "neutrino",
      fieldId: ancestors[0]?.id ?? id,
      hadronId: parent?.level === "topic" ? parent.id : (ancestors.find((a) => a.level === "topic")?.id ?? null),
      neutrinoParentId: node.parent_id ?? id,
    };
    return { node: { id: node.id, title: node.title, symbol: node.symbol ?? null, parentTitle: parent?.title ?? "" }, page, interactions: list, existing, here };
  });
}
