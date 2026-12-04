import { describe, expect, it } from "vitest";
import { matchSuggestions, type Segment } from "./suggestion-match";

const seg = (text: string, pos: number, blockId: string, inLink = false): Segment => ({ text, pos, blockId, inLink });
const s = (id: string, phrase: string, blockId = "") => ({ id, phrase, blockId });

describe("matchSuggestions", () => {
  const segments = [seg("Protons fuse via quantum tunneling.", 10, "b1"), seg("More quantum tunneling here.", 60, "b2"), seg("tunneling", 100, "b3", true)];

  it("finds the phrase in its own block first, case-insensitively", () => {
    expect(matchSuggestions(segments, [s("a", "Quantum Tunneling", "b2")])).toEqual([{ id: "a", from: 65, to: 82 }]);
  });
  it("falls back to the first occurrence anywhere when the block is gone", () => {
    expect(matchSuggestions(segments, [s("a", "quantum tunneling", "zzz")])).toEqual([{ id: "a", from: 27, to: 44 }]);
  });
  it("ignores text that is already a link and phrases that aren't there", () => {
    expect(matchSuggestions([seg("tunneling", 100, "b3", true)], [s("a", "tunneling"), s("b", "nope")])).toEqual([]);
  });
  it("never lets two suggestions claim the same words", () => {
    const r = matchSuggestions([seg("quantum tunneling", 0, "b1")], [s("a", "quantum tunneling"), s("b", "tunneling")]);
    expect(r).toEqual([{ id: "a", from: 0, to: 17 }]);
  });
});
