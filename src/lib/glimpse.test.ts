import { describe, expect, it } from "vitest";
import { glimpseOf, lineWith, pieces, wordsOf } from "./glimpse";

const NOTE = ["Uses conservation of angular momentum to confine the motion to a plane.", "Your pages", "Angular momentum $\\ell$ is constant.", "$$\\ell = \\mu r^2\\dot\\phi$$"].join("\n");

describe("glimpseOf", () => {
  it("gives the first sentence and the first formula", () => {
    const g = glimpseOf(NOTE);
    expect(g.words).toEqual([{ s: "Uses conservation of angular momentum to confine the motion to a plane." }]);
    expect(g.formula).toBe("\\ell = \\mu r^2\\dot\\phi");
  });
  it("has nothing for an empty note", () => expect(glimpseOf("")).toEqual({ words: [], formula: null }));
});

describe("pieces", () => {
  it("keeps maths whole and cuts words between words", () => {
    expect(pieces("The mass $m$ moves")).toEqual([{ s: "The mass " }, { tex: true, s: "m" }, { s: " moves" }]);
    expect(pieces("one two three four", 9)).toEqual([{ s: "one two…" }]);
  });
});

describe("lineWith", () => {
  it("finds the line that says most of the words", () => {
    expect(lineWith(NOTE, wordsOf("angular constant"))).toEqual({ line: [{ s: "Angular momentum " }, { tex: true, s: "\\ell" }, { s: " is constant." }], hits: 2 });
    expect(lineWith(NOTE, ["entropy"])).toBeNull();
    expect(lineWith("Energy:\n$$E = mc^2$$", ["energy"])!.line.at(-1)).toEqual({ tex: true, s: "E = mc^2" });
  });
});
