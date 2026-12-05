import katex from "katex";

const MAX = 16;

/** A particle's symbol as stored: trimmed, blank means none, at most 16 characters. */
export function cleanSymbol(s: string | null | undefined): string | null {
  const t = s?.trim() ?? "";
  if (!t) return null;
  if (t.length > MAX) throw new Error(`A symbol is at most ${MAX} characters`);
  return t;
}

/** KaTeX HTML for a symbol, or null when the TeX doesn't parse (show the raw text then). */
export function symbolHtml(tex: string): string | null {
  try {
    return katex.renderToString(tex, { throwOnError: true, output: "html" });
  } catch {
    return null;
  }
}

// ── A plain-text look-alike for the map, whose canvas can't run KaTeX.

const COMMANDS: Record<string, string> = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ",
  iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ", tau: "τ", upsilon: "υ",
  phi: "φ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
  hbar: "ℏ", ell: "ℓ", partial: "∂", nabla: "∇", infty: "∞", otimes: "⊗", oplus: "⊕", times: "×", cdot: "·", pm: "±",
  dagger: "†", langle: "⟨", rangle: "⟩", to: "→", rightarrow: "→", leftarrow: "←", int: "∫", sum: "∑", prod: "∏",
  in: "∈", subset: "⊂", cup: "∪", cap: "∩", leq: "≤", geq: "≥", neq: "≠", approx: "≈", equiv: "≡", sim: "∼", circ: "∘",
};
const ACCENTS: Record<string, string> = { hat: "̂", bar: "̄", tilde: "̃", dot: "̇", ddot: "̈", vec: "⃗" };
const SCRIPT: Record<string, string> = { B: "ℬ", E: "ℰ", F: "ℱ", H: "ℋ", I: "ℐ", L: "ℒ", M: "ℳ", R: "ℛ" };
const DOUBLE: Record<string, string> = { C: "ℂ", H: "ℍ", N: "ℕ", P: "ℙ", Q: "ℚ", R: "ℝ", Z: "ℤ" };
const SUP: Record<string, string> = Object.fromEntries(
  [..."0123456789+-=()ni"].map((c, i) => [c, "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ"[i]]).concat([["*", "*"], ["†", "†"], ["'", "′"]]),
);
const SUB: Record<string, string> = Object.fromEntries([..."0123456789+-=()aeoxhklmnpstij"].map((c, i) => [c, "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₒₓₕₖₗₘₙₚₛₜᵢⱼ"[i]]));

const letters = (s: string, table: Record<string, string>, base: number) =>
  [...s].map((c) => table[c] ?? (/[A-Z]/.test(c) ? String.fromCodePoint(base + c.charCodeAt(0) - 65) : c)).join("");

/** A plain-text look-alike of a TeX symbol (Greek letters, accents, super- and subscripts) for drawing on the map. */
export function symbolText(tex: string): string {
  let i = 0;
  const arg = (): string => {
    while (tex[i] === " ") i++;
    if (tex[i] === "{") {
      i++;
      const out = group("}");
      i++;
      return out;
    }
    if (tex[i] === "\\") return command();
    return tex[i++] ?? "";
  };
  const command = (): string => {
    i++; // backslash
    const name = /^[a-zA-Z]+/.exec(tex.slice(i))?.[0] ?? tex[i] ?? "";
    i += name.length || 1;
    if (!/^[a-zA-Z]/.test(name)) return name === "," || name === " " || name === ";" ? " " : name;
    if (name in COMMANDS) return COMMANDS[name];
    if (name in ACCENTS) {
      const a = arg();
      return (a.slice(0, 1) + ACCENTS[name]).normalize("NFC") + a.slice(1);
    }
    if (name === "mathcal" || name === "mathscr") return letters(arg(), SCRIPT, 0x1d49c);
    if (name === "mathbb") return letters(arg(), DOUBLE, 0x1d538);
    if (["mathrm", "mathbf", "mathit", "text", "operatorname"].includes(name)) return arg();
    return name;
  };
  const script = (table: Record<string, string>, mark: string) => {
    i++;
    const a = arg();
    return [...a].every((c) => c in table) ? [...a].map((c) => table[c]).join("") : `${mark}${a}`;
  };
  const group = (end: string): string => {
    let out = "";
    while (i < tex.length && tex[i] !== end) {
      const c = tex[i];
      if (c === "\\") out += command();
      else if (c === "^") out += script(SUP, "^");
      else if (c === "_") out += script(SUB, "_");
      else if (c === "{") out += arg();
      else {
        out += c;
        i++;
      }
    }
    return out;
  };
  return group("\u0000").trim();
}
