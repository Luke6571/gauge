import { describe, expect, it } from "vitest";
import type { GraphNode } from "@/lib/types";
import { findSeen } from "./find";
import { neighbours, seeParticles } from "./particles-store";

const n = (id: string, title: string, level: GraphNode["level"], parent_id: string | null, sort_order: number): GraphNode => ({ id, title, level, parent_id, sort_order });
const ALL = [
  n("f", "Mechanics", "field", null, 0),
  n("h1", "Orbits", "topic", "f", 0),
  n("q1", "Kepler orbits", "concept", "h1", 0),
  n("d1", "A footnote", "detail", "q1", 0),
  n("q2", "Potential", "concept", "h1", 1),
  n("h2", "Energy", "topic", "f", 1),
  n("g", "Electricity", "field", null, 1),
  n("q3", "Potential of a charge", "concept", "g", 0),
];
const seen = seeParticles(ALL, "dark");

describe("findSeen", () => {
  it("puts the best name first, then what merely holds the words", () => {
    expect(findSeen(seen, "potential", []).map((s) => s.id)).toEqual(["q2", "q3"]);
    expect(findSeen(seen, "orbits", []).map((s) => s.id)).toEqual(["h1", "q1"]);
  });
  it("lets the field narrow it down", () => expect(findSeen(seen, "potential electricity", []).map((s) => s.id)).toEqual(["q3"]));
  it("finds nothing for nothing", () => expect(findSeen(seen, " ", [])).toEqual([]));
});

describe("neighbours", () => {
  it("reads a field from top to bottom, past neutrinos, and stops at its ends", () => {
    const at = (id: string) => [neighbours(seen, id).before?.id ?? null, neighbours(seen, id).after?.id ?? null];
    expect(at("h1")).toEqual([null, "q1"]);
    expect(at("q1")).toEqual(["h1", "q2"]);
    expect(at("h2")).toEqual(["q2", null]);
    expect(at("f")).toEqual([null, null]);
  });
});
