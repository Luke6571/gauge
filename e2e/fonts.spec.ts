import { expect, test } from "@playwright/test";
import { FONTS } from "../src/lib/theme";
import { admin, cleanup, makeNode, signIn, waitSaved } from "./helpers";

const SHOTS = process.env.FONT_SHOTS; // a folder to save a picture of each font set in

/** The font each set's notes and headings should be drawn in. */
const FACES: Record<string, { head: string; text: string }> = {
  original: { head: "STIX Two Text", text: "STIX Two Text" },
  book: { head: "Literata", text: "Literata" },
  draft: { head: "iA Writer Quattro", text: "iA Writer Quattro" },
  principia: { head: "IM Fell English", text: "EB Garamond" },
  concrete: { head: "CMU Concrete", text: "CMU Concrete" },
  preprint: { head: "Courier Prime", text: "Courier Prime" },
  blackboard: { head: "Shantell Sans", text: "Shantell Sans" },
  readout: { head: "Departure Mono", text: "Departure Mono" },
};

test("a field's font changes everything typed in it, and no other field", async ({ page }) => {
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
      await page.goto(`/node/${field}`);
      await page.waitForLoadState("networkidle");
      await page.getByRole("complementary", { name: "Particles" }).getByRole("link", { name: `E2E Fonts ${s}` }).hover();
      await page.getByRole("button", { name: `More for E2E Fonts ${s}` }).click();
      await page.getByRole("menuitem", { name: "Font" }).click();
      await page.getByRole("radio", { name: new RegExp(`^${name}`) }).check();
      await expect.poll(async () => (await admin().from("nodes").select("font").eq("id", field).single()).data?.font).toBe(id);
      if (SHOTS && id === "book") await page.screenshot({ path: `${SHOTS}/field.png`, fullPage: true });

      await page.goto(`/node/${note}`);
      await expect(page.locator("main")).toHaveAttribute("data-font", id);
      const text = page.locator(".bn-editor p", { hasText: "two sources" });
      await expect(text).toBeVisible({ timeout: 30_000 });
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      const { head, text: body } = FACES[id];
      const first = (el: Element) => getComputedStyle(el).fontFamily.split(",")[0].replaceAll('"', "");
      expect(await text.evaluate(first)).toBe(body);
      // What you type now looks the same as what was there.
      await text.click();
      // On a Mac, End scrolls a page taller than the window instead of moving the caret.
      await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowRight" : "End");
      await page.keyboard.press("Enter");
      await page.keyboard.type(`typed ${id}`);
      expect(await page.locator(".bn-editor p", { hasText: `typed ${id}` }).evaluate(first)).toBe(body);
      await waitSaved(page);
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
    // Another field keeps its own, and so does the app around it.
    const other = await makeNode(`E2E Plain ${s}`, "field");
    const plain = await makeNode(`Plain ${s}`, "topic", other);
    await admin().from("nodes").update({ font: "preprint" }).eq("id", field);
    await page.goto(`/node/${plain}`);
    await expect(page.locator("main")).toHaveAttribute("data-font", "original");
    await page.goto(`/node/${note}`);
    await expect(page.locator("main")).toHaveAttribute("data-font", "preprint");
    expect(await page.getByRole("complementary", { name: "Particles" }).evaluate((el) => getComputedStyle(el).fontFamily)).toContain("IBM Plex Sans");
  } finally {
    await cleanup(page, s);
  }
});
