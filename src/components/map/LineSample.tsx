import { feynPoints, SHAPE_OF } from "@/lib/map/feynman";
import type { InteractionKind } from "@/lib/particles";

/** Small inline drawing of an interaction's line, for the key. */
export function LineSample({ kind, colour }: { kind: InteractionKind; colour: string }) {
  const d = feynPoints(SHAPE_OF[kind], 4, 10, 52, 10, 0).map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  return (
    <svg width="56" height="20" viewBox="0 0 56 20" aria-hidden="true">
      <path d={d} fill="none" stroke={colour} strokeWidth="1.4" strokeDasharray={kind === "higgs" ? "6 5" : undefined} />
    </svg>
  );
}
