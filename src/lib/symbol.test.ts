import { describe, expect, it } from "vitest";
import { cleanSymbol, symbolHtml, symbolText } from "./symbol";

describe("cleanSymbol", () => {
  it("trims, and a blank symbol is none", () => {
    expect(cleanSymbol("  \\hbar ")).toBe("\\hbar");
    expect(cleanSymbol("  ")).toBeNull();
    expect(cleanSymbol(null)).toBeNull();
  });
  it("allows at most 16 characters", () => {
    expect(cleanSymbol("x".repeat(16))).toHaveLength(16);
    expect(() => cleanSymbol("x".repeat(17))).toThrow("A symbol is at most 16 characters");
  });
});

describe("symbolHtml", () => {
  it("renders TeX with KaTeX", () => expect(symbolHtml("\\hbar")).toContain("katex"));
  it("gives null for TeX that doesn't parse", () => expect(symbolHtml("\\frac{")).toBeNull());
});

describe("symbolText (for the map's canvas)", () => {
  it.each([
    ["\\hbar", "ℏ"],
    ["\\sigma_i", "σᵢ"],
    ["E^{(1)}", "E⁽¹⁾"],
    ["\\hat{H}\\psi", "Ĥψ"],
    ["\\mathcal{H}", "ℋ"],
    ["\\otimes", "⊗"],
    ["S", "S"],
    ["x^2", "x²"],
    ["\\lambda", "λ"],
  ])("%s → %s", (tex, text) => expect(symbolText(tex)).toBe(text));
  it("keeps unknown commands readable", () => expect(symbolText("\\foo")).toBe("foo"));
});
