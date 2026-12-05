import { expect, test } from "@playwright/test";
import { admin, cleanup, makeNode, signIn, waitSaved } from "./helpers";

const stamp = Date.now();

test("selecting a phrase links it to a section of another particle; interactions follow the text", async ({
  page,
}) => {
  await signIn(page);
  try {
    const field = await makeNode(`E2E Physics ${stamp}`, "field");
    const qm = await makeNode(`Quantum Mechanics ${stamp}`, "topic", field);
    const qt = await makeNode(`Quantum Tunneling ${stamp}`, "concept", qm, [
      {
        id: "h-stellar",
        type: "heading",
        props: { level: 2 },
        content: [
          { type: "text", text: `In stellar cores ${stamp}`, styles: {} },
        ],
        children: [],
      },
      {
        id: "p1",
        type: "paragraph",
        props: {},
        content: [{ type: "text", text: "Gamow peak.", styles: {} }],
        children: [],
      },
    ]);
    const astro = await makeNode(`Astrophysics ${stamp}`, "topic", field);
    const sf = await makeNode(
      `Stellar nuclear fusion ${stamp}`,
      "concept",
      astro,
    );

    await page.goto(`/node/${sf}`);
    const editor = page.locator(".bn-editor").first();
    await editor.click();
    await page.keyboard.type("Protons fuse via quantum tunneling");
    // Select the words "quantum tunneling" and link them from the toolbar
    for (let i = 0; i < "quantum tunneling".length; i++) await page.keyboard.press("Shift+ArrowLeft");
    await page.getByRole("button", { name: "Link to particle" }).click();
    const box = page.getByRole("searchbox");
    await expect(box).toHaveValue("quantum tunneling");
    await box.fill(`stellar cores ${stamp}`);
    const option = page.getByRole("option", {
      name: `Quantum Tunneling ${stamp} › In stellar cores ${stamp}`,
    });
    await expect(option).toBeVisible({ timeout: 10_000 });
    await option.click();

    const link = page.locator(".bn-editor .gauge-link");
    await expect(link).toHaveText("quantum tunneling");
    await expect(page.locator(".bn-editor")).toContainText("Protons fuse via quantum tunneling");
    await waitSaved(page);

    await expect
      .poll(async () => (await admin().from("links").select("target_id, status, evidence").eq("source_id", sf)).data, { timeout: 10_000 })
      .toEqual([
        expect.objectContaining({
          target_id: qt,
          status: "approved",
          evidence: expect.objectContaining({ targetBlockId: "h-stellar" }),
        }),
      ]);

    // The list follows the text without a reload
    await expect(
      page.getByRole("region", { name: "Interactions" }).getByRole("listitem").filter({ hasText: `Quantum Tunneling ${stamp}` }),
    ).toContainText("in text");

    await link.click();
    await expect(page).toHaveURL(new RegExp(`/node/${qt}#h-stellar$`));
    const list = page.getByRole("region", { name: "Interactions" });
    await expect(list.getByRole("listitem").filter({ hasText: `Stellar nuclear fusion ${stamp}` })).toContainText("in text");

    // A hand-made interaction survives the text losing its link
    await list.getByRole("button", { name: "+ Add" }).click();
    await list.getByRole("searchbox").fill(`Astrophysics ${stamp}`);
    await list.getByRole("option", { name: new RegExp(`Astrophysics ${stamp}`) }).click();
    await expect(list.getByRole("listitem").filter({ hasText: "by hand" })).toHaveCount(1);

    // Remove the phrase → the connection disappears
    await page.goto(`/node/${sf}`);
    await page.locator(".bn-editor").first().click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Backspace");
    await waitSaved(page);
    await expect
      .poll(async () => (await admin().from("links").select("id").eq("source_id", sf)).data, { timeout: 10_000 })
      .toEqual([]);
    await page.goto(`/node/${qt}`);
    const after = page.getByRole("region", { name: "Interactions" }).getByRole("listitem");
    await expect(after).toHaveCount(1);
    await expect(after).toContainText(`Astrophysics ${stamp}`);
    await expect(after).toContainText("by hand");
  } finally {
    await cleanup(page, stamp);
  }
});
