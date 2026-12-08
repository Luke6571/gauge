import type { NodeLevel } from "@/lib/types";

/** What a page is, in Gauge's physics: fields hold hadrons and leptons; hadrons bind quarks; neutrinos come out of quarks and leptons. */
export type ParticleKind = "field" | "hadron" | "quark" | "lepton" | "neutrino";

export const KIND_LABEL: Record<ParticleKind, string> = {
  field: "Field",
  hadron: "Hadron",
  quark: "Quark",
  lepton: "Lepton",
  neutrino: "Neutrino",
};

export const kindWord = (kind: ParticleKind) => KIND_LABEL[kind].toLowerCase();

/** A page's kind from its database level and its parent's level (a concept is a quark inside a hadron, a lepton under a field). */
export function kindOf(level: NodeLevel, parentLevel: NodeLevel | null): ParticleKind {
  if (level === "field") return "field";
  if (level === "topic") return "hadron";
  if (level === "detail") return "neutrino";
  return parentLevel === "field" ? "lepton" : "quark";
}

/** The usual kind for a level when the parent is not at hand (a concept is then a quark). */
export const kindOfLevel = (level: NodeLevel): ParticleKind => kindOf(level, level === "concept" ? "topic" : null);

const LEVEL: Record<ParticleKind, NodeLevel> = { field: "field", hadron: "topic", quark: "concept", lepton: "concept", neutrino: "detail" };
export const levelOf = (kind: ParticleKind): NodeLevel => LEVEL[kind];

const UNDER: Record<ParticleKind | "none", ParticleKind[]> = {
  none: ["field"],
  field: ["hadron", "lepton"],
  hadron: ["quark", "neutrino"],
  quark: ["neutrino"],
  lepton: ["neutrino"],
  neutrino: [],
};
/** Kinds that can be created inside a particle of `parent` kind (null: at the top, i.e. a field). */
export const kindsUnder = (parent: ParticleKind | null): ParticleKind[] => UNDER[parent ?? "none"];

/** How two particles interact: decided by what they are, never chosen. */
export type InteractionKind = "higgs" | "strong" | "weak" | "em";

export const INTERACTION_LABEL: Record<InteractionKind, string> = { strong: "Strong", em: "Electromagnetic", weak: "Weak", higgs: "Higgs" };

type End = { kind: ParticleKind; parent_id: string | null };

/** Higgs between fields; weak whenever a neutrino is involved; strong between quarks of one hadron; otherwise electromagnetic. */
export function interactionOf(a: End, b: End): InteractionKind {
  if (a.kind === "field" && b.kind === "field") return "higgs";
  if (a.kind === "neutrino" || b.kind === "neutrino") return "weak";
  if (a.kind === "quark" && b.kind === "quark" && a.parent_id === b.parent_id) return "strong";
  return "em";
}

/** The colour a particle's interaction summary draws each kind in (no names are shown, only the colour). */
export const INTERACTION_COLOUR: Record<InteractionKind, string> = { strong: "var(--line-strong)", em: "var(--line-em)", weak: "var(--line-weak)", higgs: "var(--line-higgs)" };
