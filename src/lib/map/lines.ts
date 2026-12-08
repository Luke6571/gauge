import { direction, type Charge } from "@/lib/fieldlines";
import { freshness } from "@/lib/halflife";
import { byOrder } from "@/lib/order";
import { fieldOf, type MapNode } from "./collapse";
import { makeWaves, type Waves } from "./motion";

/** The field lines behind the map. Fields are charges, neighbours opposite; what each holds is a weaker charge of the other sign, so lines gather round it. World units throughout. */

export type Centre = Charge & { id: string; kind: "field" | "hadron" | "lepton"; field: string; freshness: number };
/** A short piece of a line: its points, whose colour it takes, how strong it is, and how far along its line it starts. Its dots flow along it (1) or back (-1), and `push` is how the waves move each point. `show` is 1, or less where lines would crowd; `key` is the same piece when the lines are worked out again. */
export type Piece = { points: [number, number][]; field: string; alpha: number; own: boolean; from: number; flow: number; push: Float32Array; show: number; key: string };
export type MapLines = { centres: Centre[]; pieces: Piece[]; waves?: Waves };

export const STEP = 5;
const PIECE = 14; // steps
const STEPS = 420;
const NONE = new Float32Array();
/** Where fields come close, lines keep apart: the more field there is round a place beyond one field's worth (`room`), the wider the gap. */
const GAP = { reach: 260, room: 1.06, per: 44, most: 22, meet: 76 };
/** Charges beyond this many: only the fields keep lines of their own, so a big map stays quick. */
const MANY = 70;

const between = (i: number) => (i % 8 === 0 ? 0 : i % 4 === 0 ? 1 : i % 2 === 0 ? 2 : 3);

/** Takes lines one at a time, most important first, and fades the pieces that run too close to lines already taken. */
function roomKeeper(fields: Charge[]) {
  const cells = new Map<number, number[]>();
  const cell = (x: number, y: number) => (Math.floor(x / GAP.most) + 50_000) * 100_000 + Math.floor(y / GAP.most) + 50_000;
  const crowding = (x: number, y: number) => fields.reduce((sum, f) => sum + Math.exp(-((f.x - x) ** 2 + (f.y - y) ** 2) / GAP.reach ** 2), 0);
  const taken = (x: number, y: number, gap: number) => {
    for (let i = -1; i < 2; i++)
      for (let j = -1; j < 2; j++) {
        const near = cells.get(cell(x + i * GAP.most, y + j * GAP.most));
        for (let z = 0; near && z < near.length; z += 2) if ((near[z] - x) ** 2 + (near[z + 1] - y) ** 2 < gap * gap) return true;
      }
    return false;
  };
  return (line: Piece[], met: boolean) => {
    const total = line.length * PIECE * STEP;
    const keep: [number, number][] = [];
    const ok = line.map((p) => {
      let close = 0;
      let tested = 0;
      let crowded = false;
      for (let e = 0; e < p.points.length; e += 2) {
        const [x, y] = p.points[e];
        tested++;
        const crowd = crowding(x, y);
        if (crowd < GAP.room) continue;
        crowded = true;
        // Lines have to come together where they start and end.
        const gone = p.from + e * STEP;
        const ease = Math.min(1, (gone + 12) / GAP.meet, met ? (Math.max(0, total - gone) + 12) / GAP.meet : 1);
        if (taken(x, y, Math.min(GAP.most, (crowd - GAP.room) * GAP.per) * ease)) close++;
      }
      const fits = close * 2 < tested;
      if (fits && crowded) keep.push(...p.points);
      return fits ? 1 : 0;
    });
    line.forEach((p, i) => (p.show = ((ok[i - 1] ?? ok[i]) + 2 * ok[i] + (ok[i + 1] ?? ok[i])) / 4));
    // Only now, so a line never makes way for itself.
    for (const [x, y] of keep) {
      const k = cell(x, y);
      const here = cells.get(k);
      if (here) here.push(x, y);
      else cells.set(k, [x, y]);
    }
  };
}

export function mapLines(nodes: MapNode[], positions: Map<string, { x: number; y: number }>, shown: Set<string>, now = new Date()): MapLines {
  const field = fieldOf(nodes);
  const fields = nodes.filter((n) => n.level === "field").sort((a, b) => byOrder(a, b) || a.id.localeCompare(b.id));
  // Round the ring the layout makes, every other field has the other sign.
  const turn = (id: string) => {
    const p = positions.get(id) ?? { x: 0, y: 0 };
    return Math.atan2(p.y, p.x);
  };
  const sign = new Map([...fields].sort((a, b) => turn(a.id) - turn(b.id)).map((f, i) => [f.id, i % 2 ? -1 : 1]));
  const level = new Map(nodes.map((n) => [n.id, n.level]));
  const centres: Centre[] = nodes.flatMap((n) => {
    const p = positions.get(n.id);
    const f = field.get(n.id);
    if (!p || !f || !shown.has(f)) return [];
    const kind = n.level === "field" ? "field" : n.level === "topic" ? "hadron" : n.level === "concept" && level.get(n.parent_id ?? "") === "field" ? "lepton" : null;
    if (!kind) return [];
    const q = (sign.get(f) ?? 1) * (kind === "field" ? 1 : -0.16);
    return [{ id: n.id, x: p.x, y: p.y, q, kind, field: f, freshness: n.excited_at && kind !== "field" ? freshness(n.excited_at, now) : 1 }];
  });
  if (!centres.length) return { centres, pieces: [] };

  const few = centres.length <= MANY;
  const charges = few ? centres : centres.filter((c) => c.kind === "field");
  const xs = charges.map((c) => c.x);
  const ys = charges.map((c) => c.y);
  const [x0, x1, y0, y1] = [Math.min(...xs) - 1300, Math.max(...xs) + 1300, Math.min(...ys) - 1000, Math.max(...ys) + 1000];
  const pieces: Piece[] = [];
  // Fields' own lines get their room first, the fields taking turns; every eighth line before the ones between, so they thin evenly.
  const jobs = charges
    .flatMap((c) => {
      const count = c.kind === "field" ? (charges.length > 30 && !few ? 24 : 48) : 18;
      const turns = Array.from({ length: count }, (_, i) => i).sort((a, b) => between(a) - between(b) || a - b);
      return turns.map((i, turn) => ({ c, i, count, turn }));
    })
    .sort((a, b) => Number(a.c.kind !== "field") - Number(b.c.kind !== "field") || a.turn - b.turn);
  const room = roomKeeper(charges.filter((c) => c.kind === "field"));
  for (const { c, i, count } of jobs) {
    const s = Math.sign(c.q);
    const mine: Piece[] = [];
    let met = false;
    const th = ((i + 0.5) * 2 * Math.PI) / count;
    let x = c.x + Math.cos(th) * 12;
    let y = c.y + Math.sin(th) * 12;
    let piece: Piece | null = null;
    for (let k = 0; k < STEPS; k++) {
      const [a, b] = direction(charges, x, y);
      const [u, v] = direction(charges, x + (a * s * STEP) / 2, y + (b * s * STEP) / 2);
      if (!u && !v) break;
      x += u * s * STEP;
      y += v * s * STEP;
      if (x < x0 || x > x1 || y < y0 || y > y1) break;
      let near = c;
      let far = Infinity;
      for (const o of charges) {
        const d = (o.x - x) ** 2 + (o.y - y) ** 2;
        if (d < far) {
          far = d;
          near = o;
        }
      }
      if (near !== c && far < 81) {
        met = true;
        break;
      }
      if (k % PIECE === 0) {
        const last: [number, number] | undefined = (piece as Piece | null)?.points.at(-1);
        piece = { points: last ? [last] : [], field: near.field, alpha: Math.max(0.12, 0.85 - Math.sqrt(far) / 550), own: c.kind !== "field", from: k * STEP, flow: s, push: NONE, show: 1, key: `${c.id} ${i} ${k}` };
        mine.push(piece);
      }
      piece!.points.push([x, y]);
    }
    room(mine, met);
    pieces.push(...mine);
  }
  const waves = makeWaves(centres.filter((c) => c.kind === "field"));
  for (const p of pieces) {
    p.push = new Float32Array(p.points.length * 4);
    p.points.forEach(([x, y], i) => p.push.set(waves(x, y), i * 4));
  }
  return { centres, pieces, waves };
}
