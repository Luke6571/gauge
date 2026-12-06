import { expect, test } from "@playwright/test";
import { cleanup, makeNode, signIn } from "./helpers";

const stamp = Date.now();

test("the sidebar stays put when you open another particle", async ({ page }) => {
  const s = stamp + 1;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Smooth ${s}`, "field");
    const a = await makeNode(`Sa ${s}`, "topic", field);
    const b = await makeNode(`Sb ${s}`, "topic", field);
    await page.goto(`/node/${a}`);
    const bar = page.getByRole("complementary", { name: "Particles" });
    await expect(bar.getByRole("link", { name: `Sb ${s}`, exact: true })).toBeVisible();
    await page.waitForLoadState("networkidle");
    // Mark this exact sidebar, and count how often it asks for the tree again.
    await bar.evaluate((el) => ((el as HTMLElement & { mark?: boolean }).mark = true));
    // Asking for the whole tree is the one server action with no arguments.
    let reloads = 0;
    page.on("request", (r) => {
      if (r.method() === "POST" && r.headers()["next-action"] && r.postData() === "[]") reloads++;
    });

    await bar.getByRole("link", { name: `Sb ${s}`, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/node/${b}$`), { timeout: 15_000 });
    await page.waitForLoadState("networkidle");
    expect(await bar.evaluate((el) => !!(el as HTMLElement & { mark?: boolean }).mark)).toBe(true);
    expect(reloads).toBe(0);

  } finally {
    await cleanup(page, s);
  }
});
