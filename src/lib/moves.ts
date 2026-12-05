import type { SupabaseClient } from "@supabase/supabase-js";
import { kindOf, kindWord, type ParticleKind } from "./particles";
import type { NodeLevel } from "./types";

export type Move = "deconfine" | "confine" | "hadronize" | "tunnel";

const MOVES: Record<ParticleKind, Move[]> = {
  quark: ["deconfine", "hadronize", "tunnel"],
  lepton: ["confine", "tunnel"],
  hadron: ["tunnel"],
  field: [],
  neutrino: [],
};
/** The moves a particle of this kind can make; a hadron still holding neutrinos (a Hadronize that stopped halfway) can Hadronize again to finish. */
export const movesFor = (kind: ParticleKind, opts: { hasNeutrinos?: boolean } = {}): Move[] =>
  kind === "hadron" && opts.hasNeutrinos ? ["hadronize", ...MOVES.hadron] : MOVES[kind];

type Row = { id: string; title: string; level: NodeLevel; parent_id: string | null };

async function find(sb: SupabaseClient, id: string): Promise<Row | null> {
  const { data, error } = await sb.from("nodes").select("id, title, level, parent_id").eq("id", id).maybeSingle();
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
  const { data, error } = await sb.from("nodes").select("id, title, level, parent_id").in("parent_id", ids);
  if (error) throw error;
  return (data ?? []) as Row[];
}

async function update(sb: SupabaseClient, ids: string[], row: Record<string, unknown>) {
  if (!ids.length) return;
  const { error } = await sb.from("nodes").update(row).in("id", ids);
  if (error) throw error;
}

/** A moved particle and everything under it lose their saved spot, so the map lays them out in their new home. */
async function unplace(sb: SupabaseClient, id: string) {
  const ids = [id];
  for (let layer = [id], i = 0; layer.length && i < 3; i++) {
    layer = (await childrenOf(sb, layer)).map((r) => r.id);
    ids.push(...layer);
  }
  await update(sb, ids, { x: null, y: null, pinned: false });
}

/** A quark leaves its hadron and becomes a lepton of the same field. */
export async function deconfine(sb: SupabaseClient, id: string): Promise<void> {
  const { kind, field } = await locate(sb, id);
  if (kind !== "quark" || !field) refuse(kind);
  await update(sb, [id], { parent_id: field!.id });
  await unplace(sb, id);
}

/** A lepton joins a hadron (of any field) and becomes one of its quarks. */
export async function confine(sb: SupabaseClient, id: string, hadronId: string): Promise<void> {
  const { kind } = await locate(sb, id);
  if (kind !== "lepton") refuse(kind);
  const hadron = await find(sb, hadronId);
  if (!hadron || hadron.level !== "topic") throw new Error("That hadron no longer exists");
  await update(sb, [id], { parent_id: hadron.id });
  await unplace(sb, id);
}

/**
 * A quark becomes a hadron of its field, and its neutrinos become that hadron's quarks.
 * The quark changes first; if the neutrinos' step stops halfway, hadronizing the new hadron again finishes it.
 */
export async function hadronize(sb: SupabaseClient, id: string): Promise<void> {
  const { node, kind, field } = await locate(sb, id);
  if (kind === "quark" && field) {
    await update(sb, [id], { level: "topic", parent_id: field.id });
  } else if (kind !== "hadron" || !(await childrenOf(sb, [node.id])).some((c) => c.level === "detail")) {
    refuse(kind);
  }
  const neutrinos = (await childrenOf(sb, [id])).filter((c) => c.level === "detail");
  await update(sb, neutrinos.map((n) => n.id), { level: "concept" });
  await unplace(sb, id);
}

/** Move to another field: a hadron takes its quarks and neutrinos with it; a quark arrives as a lepton. */
export async function tunnel(sb: SupabaseClient, id: string, fieldId: string): Promise<void> {
  const { kind, field } = await locate(sb, id);
  if (!["hadron", "quark", "lepton"].includes(kind)) refuse(kind);
  const target = await find(sb, fieldId);
  if (!target || target.level !== "field") throw new Error("That field no longer exists");
  if (field?.id === target.id) throw new Error("It is already in that field");
  await update(sb, [id], { parent_id: target.id });
  await unplace(sb, id);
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
