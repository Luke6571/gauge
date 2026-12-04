import { expect, test } from "@playwright/test";
import { admin, cleanup, makeNode, signIn, waitSaved } from "./helpers";

const stamp = Date.now();

test("[[ links a phrase to a section of another page; backlinks follow the text", async ({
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
    await page.keyboard.type("Protons fuse via ");
    await page.keyboard.type(`[[${stamp}`);
    const option = page.getByRole("option", {
      name: new RegExp(
        `Quantum Tunneling ${stamp} › In stellar cores ${stamp}`,
      ),
    });
    await expect(option).toBeVisible({ timeout: 10_000 });
    await option.click();

    const link = page.locator(".bn-editor .gauge-link");
    await expect(link).toHaveText(`In stellar cores ${stamp}`);
    await expect(page.locator(".bn-editor")).not.toContainText("[[");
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

    await link.click();
    await expect(page).toHaveURL(new RegExp(`/node/${qt}#h-stellar$`));
    await expect(page.getByTestId("backlinks")).toContainText(
      `Stellar nuclear fusion ${stamp}`,
    );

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
    await expect(page.getByTestId("backlinks")).toHaveCount(0);
  } finally {
    await cleanup(page, stamp);
  }
});
