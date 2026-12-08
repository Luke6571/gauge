import type { LinePoint } from "@/lib/fieldlines";

/** Setting particles' titles along field lines. */

export type Item = { id: string; title: string; kind: "hadron" | "lepton" | "quark"; old: boolean };
/** One letter (or a particle's dot) where it goes, `n` px along its line. */
export type Glyph = { ch: string; item: Item; size: number; width: number; x: number; y: number; angle: number; n: number };
type Measure = (ch: string, bold: boolean) => number;

const bold = (i: Item) => i.kind !== "quark";

function letters(items: Item[], size: number, measure: Measure) {
  return items.flatMap((item) => {
    const b = bold(item);
    const s = b ? size * 1.16 : size;
    return [
      { ch: "", item, size: s, width: s * (b ? 1.3 : 0.9) },
      ...[...item.title].map((ch) => ({ ch, item, size: s, width: measure(ch, b) * s * 1.02 })),
      { ch: " ", item, size: s, width: s * 0.75 },
    ];
  });
}

/** A hadron and its quarks (as many as fit) along a line whose points are `step` px apart, from point `from`; null if not even the first fits. */
export function setAlong(line: LinePoint[], from: number, group: Item[], size: number, step: number, measure: Measure): { glyphs: Glyph[]; lost: number } | null {
  const room = (line.length - 1 - from) * step;
  const width = (l: { width: number }[]) => l.reduce((a, g) => a + g.width, 0);
  let keep = group;
  let run = letters(keep, size, measure);
  while (width(run) > room) {
    keep = keep.slice(0, -1);
    if (!keep.length) return null;
    run = letters(keep, size, measure);
  }
  const total = width(run);
  const end = Math.min(line.length, from + Math.ceil(total / step));
  let lean = 0;
  for (let i = from; i < end; i++) lean += Math.cos(line[i][2]);
  // A line that runs right to left is read from its far end, so no title is upside down.
  const back = lean < 0;
  if (back) run = letters([...keep].reverse(), size, measure);
  let s = 0;
  const glyphs = run.map((g) => {
    const n = back ? total - s - g.width / 2 : s + g.width / 2;
    s += g.width;
    const at = Math.max(0, Math.min(line.length - 1, from + n / step));
    const i = Math.floor(at);
    const p = line[i];
    const p2 = line[Math.min(line.length - 1, i + 1)];
    const t = at - i;
    return { ...g, x: p[0] + (p2[0] - p[0]) * t, y: p[1] + (p2[1] - p[1]) * t, angle: p[2] + (back ? Math.PI : 0), n };
  });
  return { glyphs, lost: group.length - keep.length };
}

/** Points in square cells, to ask quickly what is near a place. */
export class Cells {
  private cells = new Map<string, [number, number][]>();
  constructor(private size: number) {}
  add(x: number, y: number) {
    const key = `${Math.floor(x / this.size)},${Math.floor(y / this.size)}`;
    const cell = this.cells.get(key);
    if (cell) cell.push([x, y]);
    else this.cells.set(key, [[x, y]]);
  }
  /** Squared distances to everything within about a cell. */
  near(x: number, y: number): number[] {
    const out: number[] = [];
    const cx = Math.floor(x / this.size);
    const cy = Math.floor(y / this.size);
    for (let i = cx - 1; i <= cx + 1; i++)
      for (let j = cy - 1; j <= cy + 1; j++) for (const [a, b] of this.cells.get(`${i},${j}`) ?? []) out.push((a - x) ** 2 + (b - y) ** 2);
    return out;
  }
}
