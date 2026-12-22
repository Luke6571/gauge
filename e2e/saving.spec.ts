import { expect, test } from "@playwright/test";
import { admin, cleanup, makeNode, signIn } from "./helpers";

test("“Saved” waits for the latest edit, even when an earlier save finishes first", async ({ page }) => {
  const s = Date.now();
  await signIn(page);
  try {
    const field = await makeNode(`E2E Saving ${s}`, "field");
    const id = await makeNode(`Note ${s}`, "topic", field, [{ type: "paragraph", content: "start" }]);
    await page.goto(`/node/${id}`);
    await page.locator(".bn-editor p", { hasText: "start" }).click();
    // Saves are slow to answer, so the second edit lands while the first is on its way.
    let answered = 0;
    await page.route(`**/node/${id}`, async (route) => {
      if (route.request().method() !== "POST" || !route.request().postData()?.includes("first")) return route.fallback();
      const res = await route.fetch();
      await new Promise((r) => setTimeout(r, 1500));
      await route.fulfill({ response: res });
      answered++;
    });
    await page.keyboard.type(" first");
    await expect(page.getByText("Saving…")).toBeVisible();
    await page.waitForTimeout(1200);
    await page.keyboard.type(" second");
    await expect.poll(() => answered, { intervals: [10] }).toBe(1);
    await expect(page.getByText("Saved", { exact: true })).toBeVisible({ timeout: 10_000 });
    const { data } = await admin().from("notes").select("plain_text").eq("node_id", id).single();
    expect(data?.plain_text).toContain("second");
  } finally {
    await cleanup(page, s);
  }
});
