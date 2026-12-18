import { expect, test } from "@playwright/test";
import { admin, cleanup, interactions, makeNode, signIn } from "./helpers";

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
      origin: "text",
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
    await expect(map).toHaveAttribute("data-interactions", "higgs");

    // Zoom in until concepts appear
    const box = (await map.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let i = 0; i < 30 && Number(await map.getAttribute("data-depth")) < 2; i++) {
      await page.mouse.wheel(0, -300);
      await page.waitForTimeout(150);
    }
    await expect(map).toHaveAttribute("data-depth", /[23]/);
    expect(await count(map, "data-visible")).toBeGreaterThan(fieldsOnly);
    await expect(map).toHaveAttribute("data-particles", /quark/);
    await expect(map).toHaveAttribute("data-interactions", /em/);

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
    await panel.getByRole("button", { name: /^Open / }).click();
    await expect(page).toHaveURL(new RegExp(`/node/${tun}$`));
  } finally {
    await cleanup(page, stamp);
  }
});

test("a concept straight under a field shows as a lepton", async ({ page }) => {
  await signIn(page);
  try {
    const phys = await makeNode(`Map Physics ${stamp}`, "field");
    await makeNode(`Map Planck ${stamp}`, "concept", phys);
    await page.goto("/map");
    const map = page.getByTestId("map");
    await page.getByRole("button", { name: "Particles" }).click();
    await expect(map).toHaveAttribute("data-depth", /[23]/);
    await expect(map).toHaveAttribute("data-particles", /lepton/);
  } finally {
    await cleanup(page, stamp);
  }
});

test("the theme switches to light and stays light after a reload", async ({ page }) => {
  await signIn(page);
  await page.goto("/map");
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("the fields move until they are paused, and stay paused", async ({ page }) => {
  await signIn(page);
  await page.goto("/map");
  const map = page.getByRole("img", { name: "Map of your particles as a field" });
  await expect(map).toHaveAttribute("data-animating", "true");
  await page.getByRole("button", { name: "Pause the fields" }).click();
  await expect(map).toHaveAttribute("data-animating", "false");
  await page.reload();
  await expect(page.getByRole("button", { name: "Play the fields" })).toBeVisible();
  await expect(map).toHaveAttribute("data-animating", "false");
  await page.getByRole("button", { name: "Play the fields" }).click();
  await expect(map).toHaveAttribute("data-animating", "true");
});

test("with reduced motion the map holds still but still works", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page);
  try {
    const phys = await makeNode(`Map Still ${stamp}`, "field");
    await page.goto("/map");
    await expect(page.getByRole("img", { name: "Map of your particles as a field" })).toHaveAttribute("data-animating", "false");
    await page.getByRole("searchbox", { name: "Search the map" }).fill(`Still ${stamp}`);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("region", { name: "Selected" })).toContainText(`Map Still ${stamp}`);
    expect(phys).toBeTruthy();
  } finally {
    await cleanup(page, stamp);
  }
});

type Pt = { x: number; y: number } | null;
const screenOf = (page: import("@playwright/test").Page, id: string) =>
  page.evaluate((i) => (window as unknown as { __gaugeMap?: { screenOf(id: string): Pt } }).__gaugeMap?.screenOf(i) ?? null, id);

test("shift-drag no longer makes an interaction", async ({ page }) => {
  const s = stamp + 10;
  await signIn(page);
  try {
    const field = await makeNode(`Drag Field ${s}`, "field");
    const hadron = await makeNode(`Drag Hadron ${s}`, "topic", field);
    const a = await makeNode(`Drag Up ${s}`, "concept", hadron);
    const b = await makeNode(`Drag Down ${s}`, "concept", hadron);
    await page.goto("/map");
    await page.getByRole("searchbox", { name: "Search the map" }).fill(`Drag Up ${s}`);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(900);
    const map = page.getByTestId("map");
    const box = (await map.boundingBox())!;
    const from = (await screenOf(page, a))!;
    const to = (await screenOf(page, b))!;
    expect(from && to).toBeTruthy();

    const edges = await map.getAttribute("data-edges");
    await page.keyboard.down("Shift");
    await page.mouse.move(box.x + from.x, box.y + from.y);
    await page.mouse.down();
    await page.mouse.move(box.x + to.x, box.y + to.y, { steps: 8 });
    await page.mouse.up();
    await page.keyboard.up("Shift");
    await page.waitForTimeout(800);
    await expect(map).toHaveAttribute("data-edges", edges!);
    await expect(page.getByRole("button", { name: /^Interact\b/ })).toHaveCount(0);
    await page.goto(`/node/${a}`);
    await expect(await interactions(page)).toContainText("No interactions yet");
  } finally {
    await cleanup(page, s);
  }
});

test("double-click creates where you click", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("gauge:collapsed:map-motion", "1")); // measured with the fields paused
  const s = stamp + 20;
  await signIn(page);
  try {
    const field = await makeNode(`Click Field ${s}`, "field");
    const hadron = await makeNode(`Click Hadron ${s}`, "topic", field);
    await makeNode(`Click Quark ${s}`, "concept", hadron);
    await page.goto("/map");
    await page.getByRole("searchbox", { name: "Search the map" }).fill(`Click Field ${s}`);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(900);
    const map = page.getByTestId("map");
    await expect(map).toHaveAttribute("data-depth", /[123]/);
    const box = (await map.boundingBox())!;
    const centre = (await screenOf(page, field))!;
    const hadronBefore = (await screenOf(page, hadron))!;

    // A point inside the field's region but outside its hadron
    const spot = await page.evaluate(
      ({ c, id, w, h }) => {
        const m = (window as unknown as { __gaugeMap: { placeAt(x: number, y: number): { parent: { id: string } | null; kinds: string[] } | null } }).__gaugeMap;
        for (let r = 40; r < 400; r += 20)
          for (let a = 0; a < 6.28; a += 0.4) {
            const x = c.x + r * Math.cos(a), y = c.y + r * Math.sin(a);
            if (x < 300 || x > w - 300 || y < 60 || y > h - 60) continue;
            const p = m.placeAt(x, y);
            if (p?.parent?.id === id && p.kinds.includes("hadron")) return { x, y };
          }
        return null;
      },
      { c: centre, id: field, w: box.width, h: box.height },
    );
    expect(spot).not.toBeNull();
    await page.mouse.dblclick(box.x + spot!.x, box.y + spot!.y);
    const dialog = page.getByRole("dialog", { name: `New hadron in Click Field ${s}` });
    await dialog.getByLabel("Name").fill(`Click New ${s}`);
    await dialog.getByRole("button", { name: "Add hadron" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Added" })).toHaveText(`Added Click New ${s}`);

    const { data } = await admin().from("nodes").select("id").eq("title", `Click New ${s}`).single();
    await expect.poll(() => screenOf(page, data!.id)).not.toBeNull();
    const made = (await screenOf(page, data!.id))!;
    expect(Math.hypot(made.x - spot!.x, made.y - spot!.y)).toBeLessThan(30);
    expect(await screenOf(page, hadron)).toEqual(hadronBefore);
  } finally {
    await cleanup(page, s);
  }
});

test("double-click inside a hadron, once its quarks show, makes a quark", async ({ page }) => {
  const s = stamp + 30;
  await signIn(page);
  try {
    const field = await makeNode(`Inside Field ${s}`, "field");
    const hadron = await makeNode(`Inside Hadron ${s}`, "topic", field);
    await makeNode(`Inside Quark ${s}`, "concept", hadron);
    await page.goto("/map");
    await page.getByRole("searchbox", { name: "Search the map" }).fill(`Inside Quark ${s}`);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(900);
    const map = page.getByTestId("map");
    await expect(map).toHaveAttribute("data-depth", /[23]/);
    const box = (await map.boundingBox())!;
    const centre = (await screenOf(page, hadron))!;
    const spot = await page.evaluate(
      ({ c, id }) => {
        const m = (window as unknown as { __gaugeMap: { placeAt(x: number, y: number): { parent: { id: string } | null } | null } }).__gaugeMap;
        for (let r = 25; r < 300; r += 10)
          for (let a = 0; a < 6.28; a += 0.5) {
            const x = c.x + r * Math.cos(a), y = c.y + r * Math.sin(a);
            if (m.placeAt(x, y)?.parent?.id === id) return { x, y };
          }
        return null;
      },
      { c: centre, id: hadron },
    );
    expect(spot).not.toBeNull();
    await page.mouse.dblclick(box.x + spot!.x, box.y + spot!.y);
    await expect(page.getByRole("dialog", { name: `New quark in Inside Hadron ${s}` })).toBeVisible();
  } finally {
    await cleanup(page, s);
  }
});

test("the selected card leaves the Scale panel visible", async ({ page }) => {
  const s = stamp + 30;
  await page.setViewportSize({ width: 1280, height: 800 });
  await signIn(page);
  try {
    const field = await makeNode(`Card Field ${s}`, "field");
    const hadron = await makeNode(`Card Hadron ${s}`, "topic", field);
    await makeNode(`Card Quark ${s}`, "concept", hadron);
    await page.goto("/map");
    await page.getByRole("searchbox", { name: "Search the map" }).fill(`Card Quark ${s}`);
    await page.keyboard.press("Enter");
    const card = await page.getByRole("region", { name: "Selected" }).boundingBox();
    const scale = await page.getByRole("navigation", { name: "Zoom level" }).boundingBox();
    expect(card && scale).toBeTruthy();
    expect(card!.y + card!.height).toBeLessThanOrEqual(scale!.y);
  } finally {
    await cleanup(page, s);
  }
});

test("hovering: no card for a hadron once quarks show; a line says what it joins; panels collapse; arrow keys move the map", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("gauge:collapsed:map-motion", "1")); // measured with the fields paused
  const s = stamp + 40;
  await signIn(page);
  try {
    const field = await makeNode(`Hover Field ${s}`, "field");
    const hadron = await makeNode(`Hover Hadron ${s}`, "topic", field);
    const a = await makeNode(`Hover Up ${s}`, "concept", hadron);
    const b = await makeNode(`Hover Down ${s}`, "concept", hadron);
    const sb = admin();
    const { data: type } = await sb.from("link_types").select("id").eq("name", "mentions").single();
    const { error } = await sb.from("links").insert({ source_id: a, target_id: b, type_id: type!.id, status: "approved", origin: "text", owner_id: process.env.ALLOWED_USER_ID });
    if (error) throw error;

    await page.goto("/map");
    const map = page.getByTestId("map");
    const search = page.getByRole("searchbox", { name: "Search the map" });
    await search.fill(`Hover Up ${s}`);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(900);
    await expect(map).toHaveAttribute("data-depth", /[23]/);
    const box = (await map.boundingBox())!;

    // Arrow keys move the map (right looks right, so things slide left), but not while typing
    const p0 = (await screenOf(page, a))!;
    await page.keyboard.press("ArrowRight");
    await expect.poll(async () => p0.x - (await screenOf(page, a))!.x).toBeGreaterThanOrEqual(39);
    await page.waitForTimeout(200);
    const p1 = (await screenOf(page, a))!;
    await page.keyboard.down("ArrowLeft");
    await page.waitForTimeout(300);
    await page.keyboard.up("ArrowLeft");
    await page.waitForTimeout(100);
    const p2 = (await screenOf(page, a))!;
    expect(p2.x - p1.x).toBeGreaterThan(100);
    expect(p2.y).toBeCloseTo(p1.y);
    await search.focus();
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(200);
    expect(await screenOf(page, a)).toEqual(p2);

    // S zooms in and A zooms out, but not while typing
    const apart = async () => {
      const [u, d] = [(await screenOf(page, a))!, (await screenOf(page, b))!];
      return Math.hypot(u.x - d.x, u.y - d.y);
    };
    const d0 = await apart();
    await page.keyboard.press("s");
    await page.waitForTimeout(200);
    expect(await apart()).toBeCloseTo(d0);
    await search.fill("");
    await search.blur();
    await page.keyboard.press("s");
    await expect.poll(apart).toBeGreaterThan(d0 * 1.15);
    await page.waitForTimeout(200);
    const d1 = await apart();
    await page.keyboard.press("a");
    await expect.poll(apart).toBeLessThan(d1 * 0.87);

    // The line between the two quarks
    const up = (await screenOf(page, a))!;
    const down = (await screenOf(page, b))!;
    const mid = { x: (up.x + down.x) / 2, y: (up.y + down.y) / 2 };
    await page.mouse.move(box.x + mid.x, box.y + mid.y, { steps: 3 });
    const tip = page.getByRole("tooltip");
    await expect(tip).toContainText("Strong");
    await expect(tip).toContainText(`Hover Up ${s}`);
    await expect(tip).toContainText(`Hover Down ${s}`);
    if (process.env.LINE_SHOT) await page.screenshot({ path: process.env.LINE_SHOT });

    // Inside the hadron, away from the line and the quarks: no card
    const L = Math.hypot(down.x - up.x, down.y - up.y);
    const off = { x: mid.x - ((down.y - up.y) / L) * 25, y: mid.y + ((down.x - up.x) / L) * 25 };
    await page.mouse.move(box.x + off.x, box.y + off.y, { steps: 3 });
    await expect(tip).toHaveCount(0);
    await expect(page.getByRole("img", { name: "Map of your particles as a field" })).toHaveCSS("cursor", "pointer"); // it is over the hadron
    await expect(page.getByText("Click to select · double-click to open")).toHaveCount(0);
    // A quark still has its card
    await page.mouse.move(box.x + down.x, box.y + down.y, { steps: 3 });
    await expect(page.getByText("Click to select · double-click to open")).toBeVisible();

    // Panels collapse, and stay collapsed after a reload
    await page.getByRole("button", { name: "Fields panel" }).press("Enter");
    await page.getByRole("button", { name: "Interactions panel" }).click();
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("button", { name: "Fields panel" })).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    if (process.env.PANEL_SHOT) await page.screenshot({ path: process.env.PANEL_SHOT });
    await page.getByRole("button", { name: "Fields panel" }).press("Enter"); // by key: the dev server’s own badge can cover it
    await page.getByRole("button", { name: "Interactions panel" }).click();
    await expect(page.getByRole("checkbox", { name: `Hover Field ${s}` })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: "Strong" })).toBeVisible();
  } finally {
    await cleanup(page, s);
  }
});
