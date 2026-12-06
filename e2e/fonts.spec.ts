import { expect, test } from "@playwright/test";
import { FONTS } from "../src/lib/theme";
import { cleanup, makeNode, signIn } from "./helpers";

const SHOTS = process.env.FONT_SHOTS; // a folder to save a picture of each font set in

/** The font each set's notes and headings should be drawn in. */
const FACES: Record<string, { head: string; text: string }> = {
  original: { head: "IBM Plex Sans", text: "IBM Plex Sans" },
  book: { head: "Literata", text: "Literata" },
  draft: { head: "iA Writer Quattro", text: "iA Writer Quattro" },
  principia: { head: "IM Fell English", text: "EB Garamond" },
  concrete: { head: "CMU Concrete", text: "CMU Concrete" },
  preprint: { head: "Courier Prime", text: "Courier Prime" },
  blackboard: { head: "Shantell Sans", text: "Shantell Sans" },
  readout: { head: "Departure Mono", text: "IBM Plex Sans" },
};

test("Settings → Font changes notes, headings and the map, and is remembered", async ({ page }) => {
  test.setTimeout(240_000);
  const s = Date.now();
  await signIn(page);
  try {
    const field = await makeNode(`E2E Fonts ${s}`, "field");
    const note = await makeNode(`Rest energy ${s}`, "topic", field, [
      { type: "heading", props: { level: 2 }, content: "At low speed" },
      { type: "paragraph", content: [
        { type: "text", text: "A particle's energy has two sources: its mass and its motion. ", styles: {} },
        { type: "text", text: "Bold, ", styles: { bold: true } },
        { type: "text", text: "italic, ", styles: { italic: true } },
        { type: "text", text: "energy(m, p)", styles: { code: true } },
      ] },
    ]);
    // The original is what's on already, so going back to it comes last.
    for (const { id, name } of [...FONTS.slice(1), FONTS[0]]) {
      await page.goto("/settings");
      await page.getByRole("radio", { name: new RegExp(`^${name}`) }).check();
      await expect(page.locator("html")).toHaveAttribute("data-font", id);
      if (SHOTS && id === "book") await page.screenshot({ path: `${SHOTS}/settings.png`, fullPage: true });

      await page.goto(`/node/${note}`);
      await expect(page.locator("html")).toHaveAttribute("data-font", id);
      const text = page.locator(".bn-editor p", { hasText: "two sources" });
      await expect(text).toBeVisible({ timeout: 30_000 });
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const { head, text: body } = FACES[id];
      const first = (el: Element) => getComputedStyle(el).fontFamily.split(",")[0].replaceAll('"', "");
      expect(await text.evaluate(first)).toBe(body);
      expect(await page.locator(".bn-editor h2").evaluate(first)).toBe(head);
      expect(await page.locator(".gauge-title").first().evaluate(first)).toBe(head);
      if (id === "principia" || id === "readout") await expect(page.locator(".bn-editor h2")).toHaveCSS("font-weight", "400");
      expect(await page.locator(".bn-editor code").first().evaluate(first)).not.toBe("monospace");
      // Really downloaded, not a lookalike standing in.
      const loaded = await page.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family.replaceAll('"', "")));
      expect(loaded).toContain(head);
      expect(loaded).toContain(body);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${id}.png` });
    }
    await page.goto("/settings");
    await page.getByRole("radio", { name: /^Principia/ }).check();
    await page.goto("/map");
    await expect(page.locator("canvas").first()).toBeVisible();
    if (SHOTS) {
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${SHOTS}/map.png` });
    }
  } finally {
    await cleanup(page, s);
  }
});
