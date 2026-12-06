import { kindsUnder, kindWord, type ParticleKind } from "./particles";

/** What a particle becomes when dropped inside another: null when that drop isn't possible. */
export function kindAfterDrop(dragged: ParticleKind, into: ParticleKind): ParticleKind | null {
  if (dragged === "field") return null;
  if (into === "field") return dragged === "hadron" ? "hadron" : "lepton";
  if (into === "hadron") return "quark";
  if (into === "quark" || into === "lepton") return "neutrino";
  return null;
}

/** Why a drop is refused (a message for the user), or null when it may go ahead. Children keep their kind and must fit. */
export function dropRefusal(dragged: ParticleKind, childKinds: ParticleKind[], into: ParticleKind): string | null {
  if (dragged === "field") return "A field can't be moved into anything.";
  if (into === "neutrino") return "A neutrino can't hold anything.";
  const next = kindAfterDrop(dragged, into);
  if (!next) return "It can't go there.";
  const fits = kindsUnder(next);
  const misfits = childKinds.filter((k) => !fits.includes(k));
  if (!misfits.length) return null;
  const kind = misfits[0];
  const n = misfits.filter((k) => k === kind).length;
  return `Move its ${n} ${kindWord(kind)}${n === 1 ? "" : "s"} out first.`;
}
