import { kindsUnder, type ParticleKind } from "@/lib/particles";
import type { Scene, SceneNode } from "./physics";

export type Placement = { parent: { id: string; title: string; kind: ParticleKind } | null; kinds: ParticleKind[]; defaultKind: ParticleKind };

const inside = (n: SceneNode, x: number, y: number) => Math.hypot(x - n.x, y - n.y) <= n.radius;

/** What a double-click at a map point makes: a quark inside a hadron, a hadron or lepton inside a field, else a new field. */
export function placeAt(scene: Scene, x: number, y: number): Placement {
  const hadron = scene.nodes.find((n) => n.particle === "hadron" && inside(n, x, y));
  const container = hadron ?? scene.regions.find((r) => inside(r, x, y));
  if (!container) return { parent: null, kinds: ["field"], defaultKind: "field" };
  // Neutrinos are made from words in a note, not by clicking empty map space.
  const kinds = kindsUnder(container.particle).filter((k) => k !== "neutrino");
  return { parent: { id: container.id, title: container.title, kind: container.particle }, kinds, defaultKind: kinds[0] };
}
