export type Theme = "dark" | "light";

/** Wide pages (Settings), remembered per browser like the theme. */
export const WIDE_COOKIE = "gauge-wide";

/** The fonts a field can be set in. What each one looks like is in app/fonts.css. */
export const FONTS = [
  { id: "original", name: "Original", about: "Plain and scientific" },
  { id: "book", name: "Book", about: "Made for long reading" },
  { id: "draft", name: "Draft", about: "Like a writing app" },
  { id: "principia", name: "Principia", about: "A science book from Newton's time" },
  { id: "concrete", name: "Concrete", about: "A sturdy maths textbook" },
  { id: "preprint", name: "Preprint", about: "A typewritten 1960s paper" },
  { id: "blackboard", name: "Blackboard", about: "Neat handwriting" },
  { id: "readout", name: "Readout", about: "An old lab instrument" },
] as const;
export type FontId = (typeof FONTS)[number]["id"];

/** The font set a field's saved value asks for; anything else is the original. */
export const readFont = (v: string | null | undefined): FontId => FONTS.find((f) => f.id === v)?.id ?? "original";

export const THEME_COOKIE = "gauge-theme";

/** The theme a cookie value asks for; anything else is the default, dark. */
export const readTheme = (v: string | undefined): Theme => (v === "light" ? "light" : "dark");

/** The palette before the December 2026 redesign: fields saved with one of these take the new colour in its place. */
const OLD_COLOURS = [
  ["#4FC3E0", "#F0A43A", "#5FCB8E", "#F27D66", "#6FA8FF", "#E5C452", "#4FD1B5", "#EE8FB0"],
  ["#0B7895", "#A8620A", "#1C7F4E", "#BF4430", "#2F5FC4", "#8A6D00", "#0E7C68", "#B0476F"],
];

/** One colour per field (no violet), tuned per theme for contrast on its ground. */
export const FIELD_COLOURS: Record<Theme, string[]> = {
  dark: ["#E9C97F", "#F2ABA3", "#9CC8EA", "#A8D6B6", "#F0B88A", "#8FD3CF", "#D3D590", "#E6B3CC"],
  light: ["#764E00", "#A0233A", "#22508A", "#25593D", "#8C3F10", "#0F5A5C", "#55570A", "#8A2A5C"],
};

export const colourForField = (index: number, theme: Theme) => FIELD_COLOURS[theme][index % FIELD_COLOURS[theme].length];

export type MapTokens = { bg: string; ink: string; muted: string; border: string };

/** Colours the map canvas draws with (the page's CSS variables carry the same values). */
export const MAP_TOKENS: Record<Theme, MapTokens> = {
  dark: {
    bg: "#222A31", ink: "#F3F1EC", muted: "#B9BDBF", border: "rgba(243,241,236,.16)",
  },
  light: {
    bg: "#F3D5D3", ink: "#1F2A44", muted: "#4F5670", border: "rgba(31,42,68,.2)",
  },
};

/** A field's colour: its chosen one (a palette colour follows the theme), else the palette by position. */
export function fieldColour(chosen: string | null | undefined, index: number, theme: Theme): string {
  if (!chosen) return colourForField(index, theme);
  const c = chosen.toUpperCase();
  const at = Math.max(...[FIELD_COLOURS.dark, FIELD_COLOURS.light, ...OLD_COLOURS].map((p) => p.indexOf(c)));
  return at >= 0 ? FIELD_COLOURS[theme][at] : chosen;
}
