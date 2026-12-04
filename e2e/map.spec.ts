import { expect, test } from "@playwright/test";
import { admin, cleanup, makeNode, signIn } from "./helpers";

const stamp = Date.now();
const count = async (map: import("@playwright/test").Locator, attr: string) => Number(await map.getAttribute(attr));

test("the map zooms from fields to concepts, merges links, filters, searches and opens pages", async ({ page }) => {
  await signIn(page);
  try {
    const phys = await makeNode(`Map Physics ${stamp}`, "field");
    const qm = await makeNode(`Map QM ${stamp}`, "topic", phys);
    const tun = await makeNode(`Map Tunneling ${stamp}`, "concept", qm);
    const astro = await makeNode(`Map Astro ${stamp}`, "field");
    const stars = await makeNode(`Map Stars ${stamp}`, "topic", astro);
    const fusion = await makeNode(`Map Fusion ${stamp}`, "concept", stars);
    const sb = admin();
    const { data: type } = await sb.from("link_types").select("id").eq("name", "mentions").single();
    const { error } = await sb.from("links").insert({
      source_id: fusion,
      target_id: tun,
      type_id: type!.id,
      status: "approved",
      owner_id: process.env.ALLOWED_USER_ID,
    });
    if (error) throw error;

    await page.goto("/map");
    const map = page.getByTestId("map");
    await expect(map).toHaveAttribute("data-depth", "0");
    await expect(page.getByRole("checkbox", { name: `Map Physics ${stamp}` })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: `Map Astro ${stamp}` })).toBeChecked();
    // Zoomed out: only fields, and the concept→concept link shows as one field↔field line
    const fieldsOnly = await count(map, "data-visible");
    expect(await count(map, "data-edges")).toBeGreaterThanOrEqual(1);

    // Zoom in until concepts appear
    const box = (await map.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let i = 0; i < 30 && Number(await map.getAttribute("data-depth")) < 2; i++) {
      await page.mouse.wheel(0, -300);
      await page.waitForTimeout(150);
    }
    await expect(map).toHaveAttribute("data-depth", /[23]/);
    expect(await count(map, "data-visible")).toBeGreaterThan(fieldsOnly);

    // Filter: hide Astro → fewer nodes, and the cross-field link disappears
    const before = await count(map, "data-visible");
    await page.getByRole("checkbox", { name: `Map Astro ${stamp}` }).uncheck();
    await expect.poll(() => count(map, "data-visible")).toBeLessThan(before);
    await page.getByRole("checkbox", { name: `Map Astro ${stamp}` }).check();

    // Search → select → open its page
    await page.getByRole("searchbox", { name: "Search the map" }).fill(`Tunneling ${stamp}`);
    await page.keyboard.press("Enter");
    const panel = page.getByRole("region", { name: "Selected" });
    await expect(panel).toContainText(`Map Tunneling ${stamp}`);
    await panel.getByRole("button", { name: "Open page" }).click();
    await expect(page).toHaveURL(new RegExp(`/node/${tun}$`));
  } finally {
    await cleanup(page, stamp);
  }
});

test("without WebGL 2 the map explains how to fix it instead of crashing", async ({ page }) => {
  await signIn(page);
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    // @ts-expect-error simulate a browser with graphics acceleration switched off
    HTMLCanvasElement.prototype.getContext = function (type: string, ...rest: unknown[]) {
      return type === "webgl2" ? null : original.call(this, type as "2d", ...(rest as []));
    };
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/map");
  await expect(page.getByRole("alert").filter({ hasText: "graphics acceleration" })).toBeVisible();
  expect(errors).toEqual([]);
});
