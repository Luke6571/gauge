import { expect, test, type Page } from "@playwright/test";
import { cleanup, makeNode, signIn } from "./helpers";

const stamp = Date.now();
const para = (text: string) => ({ type: "paragraph", props: {}, content: [{ type: "text", text, styles: {} }], children: [] });

/** A quark page whose note holds the given paragraphs; returns once the editor is ready. */
async function quarkPage(page: Page, s: number, paragraphs: string[]) {
  const field = await makeNode(`E2E Editor ${s}`, "field");
  const hadron = await makeNode(`Rings ${s}`, "topic", field);
  const q = await makeNode(`Ideals ${s}`, "concept", hadron, paragraphs.map(para));
  await page.goto(`/node/${q}`);
  await page.waitForLoadState("networkidle");
  return q;
}

test("Interact sits inside the selection toolbar", async ({ page }) => {
  const s = stamp + 1;
  await signIn(page);
  try {
    await quarkPage(page, s, ["every ideal is a kernel"]);
    await page.getByText("kernel").dblclick();
    const toolbar = page.locator(".bn-formatting-toolbar");
    await expect(toolbar).toBeVisible();
    const button = page.getByRole("button", { name: /Interact/ });
    const t = (await toolbar.boundingBox())!;
    const b = (await button.boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(t.x);
    expect(b.x + b.width).toBeLessThanOrEqual(t.x + t.width + 0.5);
    expect(b.y).toBeGreaterThanOrEqual(t.y);
    expect(b.y + b.height).toBeLessThanOrEqual(t.y + t.height + 0.5);
    expect(await button.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
  } finally {
    await cleanup(page, s);
  }
});

test("inline code from the toolbar button", async ({ page }) => {
  const s = stamp + 2;
  await signIn(page);
  try {
    await quarkPage(page, s, ["call ker on it"]);
    await page.getByText("call ker on it").click({ position: { x: 1, y: 8 } });
    for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
    for (let i = 0; i < 3; i++) await page.keyboard.press("Shift+ArrowRight");
    await page.getByRole("button", { name: "Inline code" }).click();
    await expect(page.locator(".bn-editor code")).toHaveText("ker");
    await page.getByRole("button", { name: "Inline code" }).click();
    await expect(page.locator(".bn-editor code")).toHaveCount(0);

    // Backticks stay plain text
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("use `x` here");
    await expect(page.locator(".bn-editor").first()).toContainText("use `x` here");
    await expect(page.locator(".bn-editor code")).toHaveCount(0);
  } finally {
    await cleanup(page, s);
  }
});
