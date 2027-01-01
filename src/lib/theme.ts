export type Theme = "dark" | "light";

/** localStorage: the sidebar is hidden. */
export const FOCUS_KEY = "gauge:focus";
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
    bg: "#1A1A1B", ink: "#F4F3F1", muted: "#B0B0B2", border: "rgba(255,255,255,.1)",
  },
  light: {
    bg: "#F4F6F9", ink: "#10151F", muted: "#566072", border: "rgba(16,28,54,.12)",
  },
};

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const light = (rgb: number[]) => {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** How far apart two colours are in brightness: 4.5 is enough to read words by. */
export const contrast = (a: string, b: string) => {
  const [x, y] = [light(channels(a)), light(channels(b))];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/** The colour itself, moved towards the theme's ink only as far as it takes to read it. */
function readable(hex: string, theme: Theme): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const { bg, ink } = MAP_TOKENS[theme];
  const from = channels(hex), to = channels(ink);
  for (let k = 0; k <= 1; k += 0.05) {
    const now = k ? `#${from.map((v, i) => Math.round(v + (to[i] - v) * k).toString(16).padStart(2, "0")).join("")}` : hex;
    if (contrast(now, bg) >= 4.5) return now;
  }
  return ink;
}

/** A field's colour: its chosen one (a palette colour follows the theme; any other is deepened or lightened if it would be hard to read), else the palette by position. */
export function fieldColour(chosen: string | null | undefined, index: number, theme: Theme): string {
  if (!chosen) return colourForField(index, theme);
  const c = chosen.toUpperCase();
  const at = Math.max(...[FIELD_COLOURS.dark, FIELD_COLOURS.light, ...OLD_COLOURS].map((p) => p.indexOf(c)));
  return at >= 0 ? FIELD_COLOURS[theme][at] : readable(chosen, theme);
}
