export type Theme = "dark" | "light";

/** Wide pages (Settings), remembered per browser like the theme. */
export const WIDE_COOKIE = "gauge-wide";

/** The font set (Settings), remembered per browser. What each one looks like is in app/fonts.css. */
export const FONT_COOKIE = "gauge-font";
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

/** The font set a remembered value asks for; anything else is the original. */
export const readFont = (v: string | undefined): FontId => FONTS.find((f) => f.id === v)?.id ?? "original";

export const THEME_COOKIE = "gauge-theme";

/** The theme a cookie value asks for; anything else is the default, dark. */
export const readTheme = (v: string | undefined): Theme => (v === "light" ? "light" : "dark");

/** One colour per field (no violet), tuned per theme for contrast on its ground. */
export const FIELD_COLOURS: Record<Theme, string[]> = {
  dark: ["#4FC3E0", "#F0A43A", "#5FCB8E", "#F27D66", "#6FA8FF", "#E5C452", "#4FD1B5", "#EE8FB0"],
  light: ["#0B7895", "#A8620A", "#1C7F4E", "#BF4430", "#2F5FC4", "#8A6D00", "#0E7C68", "#B0476F"],
};

export const colourForField = (index: number, theme: Theme) => FIELD_COLOURS[theme][index % FIELD_COLOURS[theme].length];

export type MapTokens = { bg: string; ink: string; muted: string; border: string; chip: string; panel: string; lattice: string };

/** Colours the map canvas draws with (the page's CSS variables carry the same values). */
export const MAP_TOKENS: Record<Theme, MapTokens> = {
  dark: {
    bg: "#080B11", ink: "#E6E9EF", muted: "#8E96A8", border: "rgba(230,233,239,.10)",
    chip: "rgba(230,233,239,.06)", panel: "rgba(12,16,24,.84)", lattice: "rgba(130,170,220,.22)",
  },
  light: {
    bg: "#F4F3EE", ink: "#15171D", muted: "#575D6B", border: "rgba(21,23,29,.12)",
    chip: "rgba(21,23,29,.04)", panel: "rgba(252,251,248,.9)", lattice: "rgba(40,62,95,.2)",
  },
};

/** A field's colour: its chosen one (a palette colour follows the theme), else the palette by position. */
export function fieldColour(chosen: string | null | undefined, index: number, theme: Theme): string {
  if (!chosen) return colourForField(index, theme);
  const c = chosen.toUpperCase();
  const at = Math.max(FIELD_COLOURS.dark.indexOf(c), FIELD_COLOURS.light.indexOf(c));
  return at >= 0 ? FIELD_COLOURS[theme][at] : chosen;
}
