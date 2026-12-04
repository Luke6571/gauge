/** A run of plain text in the editor: where it starts, which block it's in, and whether it's already a link. */
export type Segment = { text: string; pos: number; blockId: string; inLink: boolean };
export type Phrase = { id: string; phrase: string; blockId: string };

/** Where each AI suggestion's phrase sits in the document (first match in its block, else anywhere). */
export function matchSuggestions(segments: Segment[], suggestions: Phrase[]): { id: string; from: number; to: number }[] {
  const out: { id: string; from: number; to: number }[] = [];
  const overlaps = (from: number, to: number) => out.some((m) => from < m.to && to > m.from);
  const find = (candidates: Segment[], phrase: string) => {
    const needle = phrase.toLowerCase();
    for (const seg of candidates) {
      if (seg.inLink) continue;
      let at = seg.text.toLowerCase().indexOf(needle);
      while (at >= 0) {
        const from = seg.pos + at;
        if (!overlaps(from, from + phrase.length)) return { from, to: from + phrase.length };
        at = seg.text.toLowerCase().indexOf(needle, at + 1);
      }
    }
    return null;
  };
  for (const s of suggestions) {
    if (!s.phrase.trim()) continue;
    const hit = find(segments.filter((g) => g.blockId === s.blockId), s.phrase) ?? find(segments, s.phrase);
    if (hit) out.push({ id: s.id, ...hit });
  }
  return out;
}
