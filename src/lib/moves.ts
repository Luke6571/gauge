import type { SupabaseClient } from "@supabase/supabase-js";
import { byOrder } from "./order";
import { kindOf, kindWord, levelOf, type ParticleKind } from "./particles";
import { dropRefusal, kindAfterDrop } from "./placing";
import type { NodeLevel } from "./types";
import { recordOf, snapshot, type UndoRecord } from "./undo";

export type Move = "deconfine" | "confine" | "hadronize" | "tunnel";

const MOVES: Record<ParticleKind, Move[]> = {
  quark: ["deconfine", "hadronize", "tunnel"],
  lepton: ["confine", "tunnel"],
  hadron: ["tunnel"],
  field: [],
  neutrino: [],
};
/** The moves a particle of this kind can make. */
export const movesFor = (kind: ParticleKind): Move[] => MOVES[kind];

type Row = { id: string; title: string; level: NodeLevel; parent_id: string | null; sort_order?: number | null };

async function find(sb: SupabaseClient, id: string): Promise<Row | null> {
  const { data, error } = await sb.from("nodes").select("id, title, level, parent_id, sort_order").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as Row | null;
}

/** The particle, its kind and its field. */
async function locate(sb: SupabaseClient, id: string) {
  const node = await find(sb, id);
  if (!node) throw new Error("That particle no longer exists");
  const parent = node.parent_id ? await find(sb, node.parent_id) : null;
  let field: Row | null = node.level === "field" ? node : parent;
  while (field && field.level !== "field") field = field.parent_id ? await find(sb, field.parent_id) : null;
  return { node, kind: kindOf(node.level, parent?.level ?? null), field };
}

const refuse = (kind: ParticleKind): never => {
  throw new Error(`That move doesn't fit a ${kindWord(kind)}`);
};

async function childrenOf(sb: SupabaseClient, ids: string[]): Promise<Row[]> {
  if (!ids.length) return [];
  const { data, error } = await sb.from("nodes").select("id, title, level, parent_id, sort_order").in("parent_id", ids);
  if (error) throw error;
  return (data ?? []) as Row[];
}

async function update(sb: SupabaseClient, ids: string[], row: Record<string, unknown>) {
  if (!ids.length) return;
  const { error } = await sb.from("nodes").update(row).in("id", ids);
  if (error) throw error;
}

/** The particle and everything under it (a particle is at most four deep). */
async function subtree(sb: SupabaseClient, id: string): Promise<string[]> {
  const ids = [id];
  for (let layer = [id], i = 0; layer.length && i < 3; i++) {
    layer = (await childrenOf(sb, layer)).map((r) => r.id);
    ids.push(...layer);
  }
  return ids;
}

/** A moved particle and everything under it lose their saved spot, so the map lays them out in their new home. */
async function unplace(sb: SupabaseClient, id: string) {
  await update(sb, await subtree(sb, id), { x: null, y: null, pinned: false });
}

/** Run a change and say what it did to these particles (and everything under the first), for ⌘Z. */
async function tracked(sb: SupabaseClient, label: string, id: string, change: () => Promise<void>, also: string[] = []): Promise<UndoRecord> {
  const ids = [...(await subtree(sb, id)), ...also];
  const before = await snapshot(sb, ids);
  await change();
  return recordOf(label, before, await snapshot(sb, ids));
}

/** A quark leaves its hadron and becomes a lepton of the same field. */
export async function deconfine(sb: SupabaseClient, id: string): Promise<UndoRecord> {
  const { node, kind, field } = await locate(sb, id);
  if (kind !== "quark" || !field) refuse(kind);
  return tracked(sb, `Deconfined ${node.title}`, id, async () => {
    await update(sb, [id], { parent_id: field!.id });
    await unplace(sb, id);
  });
}

/** A lepton joins a hadron (of any field) and becomes one of its quarks. */
export async function confine(sb: SupabaseClient, id: string, hadronId: string): Promise<UndoRecord> {
  const { node, kind } = await locate(sb, id);
  if (kind !== "lepton") refuse(kind);
  const hadron = await find(sb, hadronId);
  if (!hadron || hadron.level !== "topic") throw new Error("That hadron no longer exists");
  return tracked(sb, `Confined ${node.title}`, id, async () => {
    await update(sb, [id], { parent_id: hadron.id });
    await unplace(sb, id);
  });
}

/** A quark becomes a hadron of its field; its neutrinos stay, now the hadron's neutrinos. */
export async function hadronize(sb: SupabaseClient, id: string): Promise<UndoRecord> {
  const { node, kind, field } = await locate(sb, id);
  if (kind !== "quark" || !field) refuse(kind);
  return tracked(sb, `Hadronized ${node.title}`, id, async () => {
    await update(sb, [id], { level: "topic", parent_id: field!.id });
    await unplace(sb, id);
  });
}

/** Move to another field: a hadron takes its quarks and neutrinos with it; a quark arrives as a lepton. */
export async function tunnel(sb: SupabaseClient, id: string, fieldId: string): Promise<UndoRecord> {
  const { node, kind, field } = await locate(sb, id);
  if (!["hadron", "quark", "lepton"].includes(kind)) refuse(kind);
  const target = await find(sb, fieldId);
  if (!target || target.level !== "field") throw new Error("That field no longer exists");
  if (field?.id === target.id) throw new Error("It is already in that field");
  return tracked(sb, `Tunnelled ${node.title}`, id, async () => {
    await update(sb, [id], { parent_id: target.id });
    await unplace(sb, id);
  });
}

/**
 * A sidebar drop: put the particle inside `parentId`, just before `beforeId` (null: at the end).
 * Its kind follows from where it lands; children that wouldn't fit under that kind refuse the drop.
 * `expect`: the kind the user was shown; a different result (the sidebar was out of date) refuses.
 */
export async function place(sb: SupabaseClient, id: string, parentId: string, beforeId: string | null, expect?: ParticleKind): Promise<UndoRecord> {
  const node = await find(sb, id);
  if (!node) throw new Error("That particle no longer exists");
  const parent = await find(sb, parentId);
  if (!parent) throw new Error("That place no longer exists");
  const oldParent = node.parent_id ? await find(sb, node.parent_id) : null;
  const grand = parent.parent_id ? await find(sb, parent.parent_id) : null;
  const dragged = kindOf(node.level, oldParent?.level ?? null);
  const into = kindOf(parent.level, grand?.level ?? null);
  if (dragged === "field") throw new Error("A field can't be moved into anything.");
  const mine = await subtree(sb, id);
  if (mine.includes(parentId)) throw new Error("It can't go inside itself.");
  const children = await childrenOf(sb, [id]);
  const refusal = dropRefusal(dragged, children.map((c) => kindOf(c.level, node.level)), into);
  if (refusal) throw new Error(refusal);
  const next = kindAfterDrop(dragged, into)!;
  // The sidebar showed (or skipped) a confirmation for the kind it expected: if that's no longer so, stop.
  if (expect && expect !== next) throw new Error("That place has changed; try again.");
  const level = levelOf(next);

  const siblings = (await childrenOf(sb, [parentId])).filter((r) => r.id !== id).sort(byOrder);
  const at = beforeId ? siblings.findIndex((r) => r.id === beforeId) : -1;
  if (beforeId && at < 0) throw new Error("That place has changed; try again.");
  const order = siblings.map((r) => r.id);
  order.splice(at < 0 ? order.length : at, 0, id);
  const moved = node.parent_id !== parentId;
  const left = moved && node.parent_id ? (await childrenOf(sb, [node.parent_id])).filter((r) => r.id !== id).sort(byOrder).map((r) => r.id) : [];

  return tracked(
    sb,
    `Moved ${node.title}`,
    id,
    async () => {
      await update(sb, [id], { parent_id: parentId, level });
      for (const [i, sid] of order.entries()) await update(sb, [sid], { sort_order: i });
      for (const [i, sid] of left.entries()) await update(sb, [sid], { sort_order: i });
      if (moved) await unplace(sb, id);
    },
    [...order, ...left],
  );
}

export type MoveTarget = { id: string; title: string; where: string | null };

/** Where a particle can go: hadrons to confine into (with their field), or the other fields to tunnel to. */
export async function moveTargets(sb: SupabaseClient, id: string, move: "confine" | "tunnel"): Promise<MoveTarget[]> {
  const { field } = await locate(sb, id);
  const { data, error } = await sb.from("nodes").select("id, title, level, parent_id").in("level", ["field", "topic"]);
  if (error) throw error;
  const rows = (data ?? []) as Row[];
  const titles = new Map(rows.filter((r) => r.level === "field").map((r) => [r.id, r.title]));
  const list =
    move === "confine"
      ? rows.filter((r) => r.level === "topic").map((r) => ({ id: r.id, title: r.title, where: titles.get(r.parent_id ?? "") ?? null }))
      : rows.filter((r) => r.level === "field" && r.id !== field?.id).map((r) => ({ id: r.id, title: r.title, where: null }));
  return list.sort((a, b) => a.title.localeCompare(b.title));
}
