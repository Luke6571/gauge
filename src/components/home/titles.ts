import type { LinePoint } from "@/lib/fieldlines";

/** Setting particles' titles along field lines. */

export type Item = { id: string; title: string; kind: "hadron" | "lepton" | "quark"; old: boolean };
/** One letter (or a particle's dot) where it goes, `n` px along its line. */
export type Glyph = { ch: string; item: Item; size: number; width: number; x: number; y: number; angle: number; n: number };
type Measure = (ch: string, bold: boolean) => number;

const bold = (i: Item) => i.kind !== "quark";

type Letter = { ch: string; item: Item; size: number; width: number };
/** Titles ready to be set: their letters read forwards, and with the titles in the opposite order for a line that is read backwards. */
export type Run = { on: Letter[]; back: Letter[]; width: number };

/** The letters of a hadron and its quarks, one title after another. */
export function letters(items: Item[], size: number, measure: Measure): Run {
  const titles = items.map((item): Letter[] => {
    const b = bold(item);
    const s = b ? size * 1.16 : size;
    return [
      { ch: "", item, size: s, width: s * (b ? 1.3 : 0.9) },
      ...[...item.title].map((ch) => ({ ch, item, size: s, width: measure(ch, b) * s * 1.02 })),
      { ch: " ", item, size: s, width: s * 0.75 },
    ];
  });
  const on = titles.flat();
  return { on, back: titles.reverse().flat(), width: on.reduce((a, g) => a + g.width, 0) };
}

/** Set a run along a line whose points are `step` px apart, from point `from`; null as soon as `fine` refuses a letter. */
export function setAlong(line: LinePoint[], from: number, run: Run, step: number, fine?: (g: Glyph) => boolean): Glyph[] | null {
  const end = Math.min(line.length, from + Math.ceil(run.width / step));
  let lean = 0;
  for (let i = from; i < end; i++) lean += Math.cos(line[i][2]);
  // A line that runs right to left is read from its far end, so no title is upside down.
  const back = lean < 0;
  let s = 0;
  const glyphs: Glyph[] = [];
  for (const { ch, item, size, width } of back ? run.back : run.on) {
    const n = back ? run.width - s - width / 2 : s + width / 2;
    s += width;
    const at = Math.max(0, Math.min(line.length - 1, from + n / step));
    const i = Math.floor(at);
    const p = line[i];
    const p2 = line[Math.min(line.length - 1, i + 1)];
    const t = at - i;
    const g = { ch, item, size, width, x: p[0] + (p2[0] - p[0]) * t, y: p[1] + (p2[1] - p[1]) * t, angle: p[2] + (back ? Math.PI : 0), n };
    if (fine && !fine(g)) return null;
    glyphs.push(g);
  }
  return glyphs;
}

/** Points in square cells, to ask quickly what is near a place. */
export class Cells {
  private cells = new Map<number, [number, number][]>();
  constructor(private size: number) {}
  private key = (x: number, y: number) => Math.floor(x / this.size) * 100_003 + Math.floor(y / this.size);
  add(x: number, y: number) {
    const key = this.key(x, y);
    const cell = this.cells.get(key);
    if (cell) cell.push([x, y]);
    else this.cells.set(key, [[x, y]]);
  }
  remove(x: number, y: number) {
    const cell = this.cells.get(this.key(x, y));
    const i = cell?.findIndex(([a, b]) => a === x && b === y) ?? -1;
    if (i >= 0) cell!.splice(i, 1);
  }
  /** Squared distances to everything within about a cell. */
  near(x: number, y: number, out: number[] = []): number[] {
    out.length = 0;
    const cx = Math.floor(x / this.size);
    const cy = Math.floor(y / this.size);
    for (let i = cx - 1; i <= cx + 1; i++)
      for (let j = cy - 1; j <= cy + 1; j++) {
        const cell = this.cells.get(i * 100_003 + j);
        if (cell) for (const p of cell) out.push((p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y));
      }
    return out;
  }
}
