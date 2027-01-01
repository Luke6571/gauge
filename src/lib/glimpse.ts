/** A piece of a note's plain text: words, or maths to set. */
export type Piece = { tex?: true; s: string };
export type Glimpse = { words: Piece[]; formula: string | null };

const isFormula = (line: string) => /^\$\$[\s\S]*\$\$$/.test(line);

/** Words and maths of a line, cut after about `max` letters (never inside a formula). */
export function pieces(line: string, max = 220): Piece[] {
  const out: Piece[] = [];
  let left = max;
  for (const [i, s] of line.split("$").entries()) {
    if (!s) continue;
    if (i % 2) {
      out.push({ tex: true, s });
      left -= Math.min(s.length, 12);
    } else if (s.length > left) {
      out.push({ s: `${s.slice(0, left).replace(/\s+\S*$/, "")}…` });
      return out;
    } else {
      out.push({ s });
      left -= s.length;
    }
    if (left <= 0) return out;
  }
  return out;
}

/** The start of a note: its first real sentence, and its first formula. */
export function glimpseOf(plain: string): Glimpse {
  const lines = plain.split("\n").map((l) => l.trim()).filter(Boolean);
  const first = lines.find((l) => !isFormula(l) && l.length > 40) ?? lines.find((l) => !isFormula(l)) ?? "";
  const formula = lines.find((l) => isFormula(l) && l.length < 160);
  return { words: pieces(first), formula: formula ? formula.slice(2, -2).trim() : null };
}

/** The words to look for in what was typed. */
export const wordsOf = (q: string) => [...new Set(q.toLowerCase().split(/\s+/).filter((w) => w.length > 1))].slice(0, 6);

/** The line of a note that says most of `words`, starting a little before the first of them; null if none do. */
export function lineWith(plain: string, words: string[]): { line: Piece[]; hits: number } | null {
  let best: string | null = null;
  let next = "";
  let most = 0;
  const lines = plain.split("\n");
  for (const [i, raw] of lines.entries()) {
    const low = raw.toLowerCase();
    const n = words.filter((w) => low.includes(w)).length;
    if (n > most) {
      most = n;
      best = raw.trim();
      next = lines[i + 1]?.trim() ?? "";
    }
  }
  if (!best) return null;
  if (isFormula(best)) return { line: [{ tex: true, s: best.slice(2, -2).trim() }], hits: most };
  const at = Math.min(...words.map((w) => best!.toLowerCase().indexOf(w)).filter((i) => i >= 0));
  // "Angular momentum:" says little without the formula it introduces.
  if (best.endsWith(":") && isFormula(next) && next.length < 90) return { line: [...pieces(best), { s: "  " }, { tex: true, s: next.slice(2, -2).trim() }], hits: most };
  const from = at > 60 && !best.includes("$") ? best.indexOf(" ", at - 40) + 1 : 0;
  return { line: pieces((from ? "…" : "") + best.slice(from), 130), hits: most };
}
