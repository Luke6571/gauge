import { expect, test } from "@playwright/test";
import { admin, cleanup, makeNode, signIn } from "./helpers";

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

// Next keeps the last 3 pages alive on its own, so each test walks past more than that before coming back.
for (const mode of ["unchanged", "edited", "left mid-edit"] as const) {
  test(`coming back to a particle: ${mode}`, async ({ page }) => {
    const s = stamp + 10 + mode.length;
    await signIn(page);
    try {
      const field = await makeNode(`E2E Back ${s}`, "field");
      const names = ["Ba", "Bb", "Bc", "Bd", "Be"].map((n) => `${n} ${s}`);
      const ids: string[] = [];
      for (const n of names) ids.push(await makeNode(n, "topic", field, [{ type: "paragraph", content: `Text of ${n}` }]));
      const bar = page.getByRole("complementary", { name: "Particles" });
      const editor = page.locator(".bn-editor:visible").first();
      const saved = (text: string) =>
        expect.poll(async () => (await admin().from("notes").select("plain_text").eq("node_id", ids[0]).single()).data?.plain_text, { timeout: 15_000 }).toContain(text);
      const open = async (i: number) => {
        await bar.getByRole("link", { name: names[i], exact: true }).click();
        await expect(page).toHaveURL(new RegExp(`/node/${ids[i]}$`), { timeout: 15_000 });
        await expect(editor).toContainText(`Text of ${names[i]}`, { timeout: 15_000 });
      };
      await page.goto(`/node/${field}`);
      await open(0);
      if (mode !== "unchanged") {
        await editor.getByText(`Text of ${names[0]}`).click();
        await page.keyboard.press("End");
        await page.keyboard.type(" plus my edit");
        if (mode === "edited") await saved("plus my edit");
      }
      for (const i of [1, 2, 3, 4]) await open(i);
      await page.waitForLoadState("networkidle");

      let fetched = 0;
      page.on("request", (r) => {
        if (r.method() === "GET" && new URL(r.url()).pathname === `/node/${ids[0]}` && !r.headers()["next-router-prefetch"]) fetched++;
      });
      await open(0);
      if (mode === "unchanged") expect(fetched).toBe(0); // straight from the browser
      else {
        await expect(editor).toContainText("plus my edit");
        await editor.getByText("plus my edit").click();
        await page.keyboard.press("End");
        await page.keyboard.type(" and more");
        await saved("plus my edit and more"); // not refused as out of date
        await page.reload();
        await expect(editor).toContainText("plus my edit and more", { timeout: 15_000 });
      }
    } finally {
      await cleanup(page, s);
    }
  });
}
