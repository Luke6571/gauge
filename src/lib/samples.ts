import type { SupabaseClient } from "@supabase/supabase-js";
import { toPlainText } from "@/components/editor/plain-text";
import { extractLinks, syncTextLinks } from "./links";
import { pageBlock } from "./note-blocks";
import { deleteNote } from "./notes";
import { levelOf, type ParticleKind } from "./particles";

/** `ordered`: the sidebar lists them in this order, not alphabetically. */
export type SampleSet = { nodes: SampleNode[]; ordered?: boolean };

type SampleNode = {
  key: string;
  title: string;
  kind: ParticleKind;
  parent: string | null;
  description?: string;
  symbol?: string;
  colour?: string;
  /** Last excited this many months ago (so it has started to decay). */
  monthsAgo?: number;
  /** Its note, a paragraph per line. `[[key]]` highlights the words of that particle's title, `[[key|words]]` other words: every interaction comes from these. */
  text?: string;
};

const n = (key: string, title: string, kind: ParticleKind, parent: string | null, extra: Partial<SampleNode> = {}): SampleNode => ({ key, title, kind, parent, ...extra });

/** A small universe that shows every kind of particle and interaction. Marked as samples so it can be removed in one go. */
export const SAMPLE: SampleSet = {
  nodes: [
    // Fields
    n("qm", "Quantum Mechanics", "field", null, { description: "States, operators and measurement: how the very small behaves.", colour: "#4FC3E0" }),
    n("la", "Linear Algebra", "field", null, { description: "Vectors, maps between them, and the numbers that describe those maps.", colour: "#F0A43A" }),
    n("cm", "Classical Mechanics", "field", null, { description: "Motion from forces, energy and least action.", colour: "#5FCB8E" }),
    n("gt", "Group Theory", "field", null, { description: "The mathematics of symmetry.", colour: "#F27D66" }),

    // Quantum Mechanics
    n("spin", "Spin", "hadron", "qm", { symbol: "S", text: "Spin is angular momentum that particles carry intrinsically, measured in units of ħ/2. What a measurement of it gives follows the [[born]]." }),
    n("pauli", "Pauli matrices", "quark", "spin", { symbol: "\\sigma_i", text: "Three 2×2 Hermitian matrices that represent spin-½ observables; each picks an axis of the [[bloch]]. For example, [[sigmax]]." }),
    n("bloch", "Bloch sphere", "quark", "spin", { text: "Every pure state of a two-level system is a point on a sphere." }),
    n("stern", "Stern–Gerlach experiment", "quark", "spin", { monthsAgo: 5, text: "A beam of silver atoms splits in two in a non-uniform magnetic field: spin is quantised." }),
    n("waves", "Wave mechanics", "hadron", "qm", { text: "The state of a system is a wavefunction that evolves by the Schrödinger equation." }),
    n("schrod", "Schrödinger equation", "quark", "waves", { symbol: "\\hat{H}\\psi", text: "The equation of motion for a wavefunction: iħ ∂ψ/∂t = Hψ, where ħ is the [[planck]]." }),
    n("tunnel", "Quantum tunnelling", "quark", "waves", { monthsAgo: 6, text: "A particle can cross a barrier higher than its energy, with a probability that falls off exponentially. [[alpha]] is the classic case." }),
    n("pert", "Perturbation theory", "hadron", "qm", { monthsAgo: 4, text: "Solve a hard problem as a small change to one you can already solve." }),
    n("first", "First-order energy shift", "quark", "pert", { symbol: "E^{(1)}", text: "To first order the energy moves by the expected value of the perturbation, read off with the [[spectral]]." }),
    n("planck", "Planck constant", "lepton", "qm", { symbol: "\\hbar", text: "The quantum of action; it sets the scale where quantum effects matter: [[hbarval]]." }),
    n("born", "Born rule", "lepton", "qm", { text: "The probability of an outcome is the squared size of its amplitude." }),

    // Linear Algebra
    n("eigen", "Eigenvalues", "hadron", "la", { symbol: "\\lambda", text: "Directions a linear map only stretches, and by how much." }),
    n("charpoly", "Characteristic polynomial", "quark", "eigen", { text: "det(A − λI) = 0 gives the eigenvalues of A; with a [[det2]] it is a quadratic. It is the first step to the [[spectral]]." }),
    n("spectral", "Spectral theorem", "quark", "eigen", { text: "A Hermitian operator has real eigenvalues and an orthonormal basis of eigenvectors, even in a [[hilbert]]." }),
    n("inner", "Inner product spaces", "hadron", "la", { text: "Vector spaces with a notion of length and angle." }),
    n("gram", "Gram–Schmidt process", "quark", "inner", { monthsAgo: 7, text: "Turns any basis into an orthonormal one, one vector at a time." }),
    n("hilbert", "Hilbert space", "quark", "inner", { symbol: "\\mathcal{H}", text: "A complete inner product space; quantum states live here." }),
    n("tensor", "Tensor product", "lepton", "la", { symbol: "\\otimes", text: "Combines two vector spaces into one whose dimension is the product of theirs, as when a particle's position and [[spin|spin]] are described together." }),

    // Classical Mechanics
    n("lagr", "Lagrangian mechanics", "hadron", "cm", { symbol: "L", text: "Motion follows the path that makes the action stationary." }),
    n("el", "Euler–Lagrange equation", "quark", "lagr", { text: "d/dt(∂L/∂q̇) = ∂L/∂q: the equation of motion from a Lagrangian, derived from the [[action]]." }),
    n("action", "Principle of least action", "quark", "lagr", { symbol: "S", text: "Of all paths between two points, nature takes one where the action is stationary." }),
    n("ham", "Hamiltonian mechanics", "hadron", "cm", { symbol: "H", text: "Motion as flow in phase space, generated by the energy. Quantised, it becomes the [[schrod]]." }),
    n("poisson", "Poisson bracket", "quark", "ham", { text: "{f, H} gives how any quantity f changes in time; H comes from L by a [[legendre]]." }),
    n("noether", "Noether's theorem", "lepton", "cm", { text: "Every continuous [[symmetry|symmetry]] gives a conserved quantity: symmetry in time means [[energy]]." }),

    // Group Theory
    n("lie", "Lie groups", "hadron", "gt", { text: "Groups that are also smooth spaces, such as rotations." }),
    n("su2", "SU(2)", "quark", "lie", { symbol: "SU(2)", text: "2×2 unitary matrices of determinant one; the group behind spin-½, generated by the [[pauli]]. In short: [[pauliex]]." }),
    n("algebra", "Lie algebra", "quark", "lie", { symbol: "\\mathfrak{g}", text: "The tangent space at the identity, with the commutator as product." }),
    n("reps", "Representations", "hadron", "gt", { monthsAgo: 5, text: "A group acting on a vector space by linear maps." }),
    n("irreps", "Irreducible representations", "quark", "reps", { text: "Representations with no smaller invariant subspace; the states of a [[spin|spin]] are the classic example." }),
    n("symmetry", "Symmetry", "lepton", "gt", { text: "A change that leaves something the same." }),
    n("cosets", "Cosets", "lepton", "gt", { monthsAgo: 6, text: "The translates of a subgroup; they split a group into equal pieces." }),

    // Neutrinos
    n("sigmax", "σx in the z basis", "neutrino", "pauli"),
    n("hbarval", "ħ = 1.055 × 10⁻³⁴ J·s", "neutrino", "planck"),
    n("alpha", "Alpha decay", "neutrino", "tunnel", { text: "A helium nucleus tunnels out of a heavy one. Like the [[stern]], it showed quantum rules at work in matter." }),
    n("det2", "2×2 determinant", "neutrino", "charpoly", { text: "ad − bc. Each of the [[pauli]] has determinant −1." }),
    n("energy", "Energy is conserved", "neutrino", "noether"),
    n("pauliex", "Pauli matrices generate SU(2)", "neutrino", "su2"),
    n("legendre", "Legendre transform", "neutrino", "poisson"),
  ],
};

const MONTH_MS = 30 * 24 * 3600 * 1000;
const DEPTH: Record<ParticleKind, number> = { field: 0, hadron: 1, lepton: 1, quark: 2, neutrino: 3 };

const MARK = /\[\[(\w+)(?:\|([^\]]+))?\]\]/g;

/** Every interaction the sample texts make: the highlights, and each neutrino in its parent's text. */
export function sampleLinks(set: SampleSet = SAMPLE): { from: string; to: string }[] {
  return set.nodes.flatMap((s) => [...(s.text ?? "").matchAll(MARK)].map((m) => ({ from: s.key, to: m[1] })));
}

/** A sample's note: its paragraphs with highlights, then (for a hadron) a block per quark. */
function sampleNote(s: SampleNode, ids: Map<string, string>, set: SampleSet): unknown[] {
  const blocks: unknown[] = (s.text ?? "").split("\n").map((line) => {
    const content: unknown[] = [];
    let at = 0;
    for (const m of line.matchAll(MARK)) {
      if (m.index > at) content.push({ type: "text", text: line.slice(at, m.index), styles: {} });
      const target = set.nodes.find((x) => x.key === m[1])!;
      content.push({ type: "nodeLink", props: { targetId: ids.get(target.key)!, targetBlockId: "", label: target.title }, content: [{ type: "text", text: m[2] ?? target.title, styles: {} }] });
      at = m.index + m[0].length;
    }
    if (at < line.length) content.push({ type: "text", text: line.slice(at), styles: {} });
    return { type: "paragraph", props: {}, content, children: [] };
  });
  if (s.kind === "hadron") for (const q of set.nodes.filter((x) => x.parent === s.key && x.kind === "quark")) blocks.push(pageBlock(ids.get(q.key)!));
  return blocks;
}

export async function hasSamples(sb: SupabaseClient): Promise<boolean> {
  const { data, error } = await sb.from("nodes").select("id").eq("is_sample", true).limit(1);
  if (error) throw error;
  return (data ?? []).length > 0;
}

/** Samples loaded before every interaction came from words: they still have hand-made interactions. */
export async function hasOldSamples(sb: SupabaseClient): Promise<boolean> {
  const { data, error } = await sb.from("nodes").select("id").eq("is_sample", true);
  if (error) throw error;
  const ids = ((data ?? []) as { id: string }[]).map((r) => r.id);
  if (!ids.length) return false;
  const { data: rows, error: lErr } = await sb.from("links").select("id").eq("origin", "manual").in("source_id", ids).limit(1);
  if (lErr) throw lErr;
  return (rows ?? []).length > 0;
}

/** Add a sample set, by default the sample universe (does nothing if it is already there). */
export async function loadSamples(sb: SupabaseClient, set: SampleSet = SAMPLE): Promise<{ created: number }> {
  if (await hasSamples(sb)) return { created: 0 };
  const ids = new Map<string, string>();
  const now = Date.now();
  for (let depth = 0; depth <= 3; depth++) {
    const batch = set.nodes.filter((s) => DEPTH[s.kind] === depth);
    const rows = batch.map((s) => ({
      title: s.title,
      level: levelOf(s.kind),
      parent_id: s.parent ? ids.get(s.parent)! : null,
      description: s.description ?? null,
      symbol: s.symbol ?? null,
      colour: s.kind === "field" ? (s.colour ?? null) : null,
      excited_at: new Date(now - (s.monthsAgo ?? 0) * MONTH_MS).toISOString(),
      is_sample: true,
      ...(set.ordered ? { sort_order: set.nodes.indexOf(s) } : {}),
    }));
    const { data, error } = await sb.from("nodes").insert(rows).select("id, title");
    if (error) throw error;
    const byTitle = new Map(((data ?? []) as { id: string; title: string }[]).map((r) => [r.title, r.id]));
    for (const s of batch) ids.set(s.key, byTitle.get(s.title)!);
  }

  const notes = set.nodes
    .filter((s) => s.text && s.kind !== "field")
    .map((s) => {
      const content = sampleNote(s, ids, set);
      return { node_id: ids.get(s.key)!, content, plain_text: toPlainText(content as never) };
    });
  if (notes.length) {
    const { error } = await sb.from("notes").insert(notes);
    if (error) throw error;
  }
  // The interactions come from the words, as they do when you write them yourself.
  for (const note of notes) await syncTextLinks(sb, note.node_id, extractLinks(note.content));
  return { created: set.nodes.length };
}

/** Remove every sample particle (with its notes and files), deepest first. Your own particles are untouched. */
export async function removeSamples(sb: SupabaseClient): Promise<{ removed: number }> {
  const { data, error } = await sb.from("nodes").select("id, level").eq("is_sample", true);
  if (error) throw error;
  const rows = (data ?? []) as { id: string; level: string }[];
  if (!rows.length) return { removed: 0 };
  // Your own particles inside a sample would block the delete halfway: say so before touching anything.
  const { data: inside, error: iErr } = await sb.from("nodes").select("title, is_sample").in("parent_id", rows.map((r) => r.id));
  if (iErr) throw iErr;
  const mine = ((inside ?? []) as { title: string; is_sample: boolean | null }[]).filter((r) => !r.is_sample).map((r) => r.title);
  if (mine.length) throw new Error(`Move your own particles out of the samples first: ${mine.join(", ")}`);
  const { data: notes, error: nErr } = await sb.from("notes").select("id").in("node_id", rows.map((r) => r.id));
  if (nErr) throw nErr;
  for (const note of (notes ?? []) as { id: string }[]) await deleteNote(sb, note.id);
  for (const level of ["detail", "concept", "topic", "field"]) {
    const ids = rows.filter((r) => r.level === level).map((r) => r.id);
    if (!ids.length) continue;
    const { error: dErr } = await sb.from("nodes").delete().in("id", ids);
    if (dErr) throw dErr;
  }
  return { removed: rows.length };
}

/**
 * Samples loaded before every interaction came from words are swapped for the current ones (the user's
 * choice: what was written in them goes too). Kept when the user's own particles sit inside them.
 */
export async function replaceOldSamples(sb: SupabaseClient): Promise<"replaced" | "kept" | "none"> {
  if (!(await hasOldSamples(sb))) return "none";
  try {
    await removeSamples(sb);
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("Move your own particles out")) return "kept";
    throw e;
  }
  await loadSamples(sb);
  return "replaced";
}
