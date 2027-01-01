import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { colourForField, contrast, fieldColour, FIELD_COLOURS, FONTS, MAP_TOKENS, readFont, readTheme } from "./theme";

const hue = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (!d) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};

describe("readTheme", () => {
  it("defaults to dark", () => expect(readTheme(undefined)).toBe("dark"));
  it("reads light", () => expect(readTheme("light")).toBe("light"));
  it("ignores junk", () => expect(readTheme("x")).toBe("dark"));
});

describe("field colours", () => {
  it("cycles through the palette", () => expect(colourForField(9, "dark")).toBe(FIELD_COLOURS.dark[1]));
  it("has eight colours per theme", () => {
    expect(FIELD_COLOURS.dark).toHaveLength(8);
    expect(FIELD_COLOURS.light).toHaveLength(8);
  });
  it("uses no violet", () => {
    for (const c of [...FIELD_COLOURS.dark, ...FIELD_COLOURS.light]) {
      const h = hue(c);
      expect(h < 250 || h > 300, `${c} has hue ${h}`).toBe(true);
    }
  });
  it("has map tokens for both themes", () => {
    expect(MAP_TOKENS.dark.bg).toBe("#1A1A1B");
    expect(MAP_TOKENS.light.bg).toBe("#F4F6F9");
  });
});

describe("fieldColour", () => {
  it("falls back to the palette by position", () => expect(fieldColour(null, 2, "dark")).toBe(FIELD_COLOURS.dark[2]));
  it("shows a chosen palette colour in the current theme's tone", () =>
    expect(fieldColour(FIELD_COLOURS.dark[3], 0, "light")).toBe(FIELD_COLOURS.light[3]));
  it("gives a field saved with an old palette colour the new one in its place", () => expect(fieldColour("#4FC3E0", 5, "dark")).toBe(FIELD_COLOURS.dark[0]));
  it("makes a chosen colour readable on either ground, and no more than that", () => {
    for (const c of ["#4DB6AC", "#F2C14E", "#B794F6", "#202020"])
      for (const theme of ["dark", "light"] as const) {
        const seen = fieldColour(c, 0, theme);
        expect(contrast(seen, MAP_TOKENS[theme].bg)).toBeGreaterThanOrEqual(4.5);
      }
    expect(fieldColour("#4DB6AC", 0, "dark")).toBe("#4DB6AC");
  });
  it("keeps any other chosen colour as it is", () => expect(fieldColour("#123456", 0, "light")).toBe("#123456"));
});

describe("fonts", () => {
  it("falls back to the original for anything unknown", () => {
    expect(readFont("book")).toBe("book");
    expect(readFont("wingdings")).toBe("original");
    expect(readFont(undefined)).toBe("original");
  });
  it("gives every set its fonts in fonts.css", () => {
    const css = readFileSync("src/app/fonts.css", "utf8");
    for (const f of FONTS) expect(css).toContain(`[data-font="${f.id}"]`);
  });
});
