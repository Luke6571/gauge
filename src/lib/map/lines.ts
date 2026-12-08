import { direction, type Charge } from "@/lib/fieldlines";
import { freshness } from "@/lib/halflife";
import { byOrder } from "@/lib/order";
import { fieldOf, type MapNode } from "./collapse";
import { makeWaves, type Waves } from "./motion";

/** The field lines behind the map. Fields are charges, neighbours opposite; what each holds is a weaker charge of the other sign, so lines gather round it. World units throughout. */

export type Centre = Charge & { id: string; kind: "field" | "hadron" | "lepton"; field: string; freshness: number };
/** A short piece of a line: its points, whose colour it takes, how strong it is, and how far along its line it starts. Its dots flow along it (1) or back (-1), and `push` is how the waves move each point. */
export type Piece = { points: [number, number][]; field: string; alpha: number; own: boolean; from: number; flow: number; push: Float32Array };
export type MapLines = { centres: Centre[]; pieces: Piece[]; waves?: Waves };

export const STEP = 5;
const PIECE = 14; // steps
const STEPS = 420;
const NONE = new Float32Array();
/** Charges beyond this many: only the fields keep lines of their own, so a big map stays quick. */
const MANY = 70;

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
  for (const c of charges) {
    const count = c.kind === "field" ? (charges.length > 30 && !few ? 24 : 48) : 18;
    const s = Math.sign(c.q);
    for (let i = 0; i < count; i++) {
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
        if (near !== c && far < 81) break;
        if (k % PIECE === 0) {
          const last: [number, number] | undefined = (piece as Piece | null)?.points.at(-1);
          piece = { points: last ? [last] : [], field: near.field, alpha: Math.max(0.12, 0.85 - Math.sqrt(far) / 550), own: c.kind !== "field", from: k * STEP, flow: s, push: NONE };
          pieces.push(piece);
        }
        piece!.points.push([x, y]);
      }
    }
  }
  const waves = makeWaves(centres.filter((c) => c.kind === "field"));
  for (const p of pieces) {
    p.push = new Float32Array(p.points.length * 4);
    p.points.forEach(([x, y], i) => p.push.set(waves(x, y), i * 4));
  }
  return { centres, pieces, waves };
}
