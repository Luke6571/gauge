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
  hadron: ["quark"],
  quark: ["neutrino"],
  lepton: ["neutrino"],
  neutrino: [],
};
/** Kinds that can be created inside a particle of `parent` kind (null: at the top, i.e. a field). */
export const kindsUnder = (parent: ParticleKind | null): ParticleKind[] => UNDER[parent ?? "none"];
