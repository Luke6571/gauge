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
    await page.getByRole("button", { name: "Interact" }).click();
    const box = page.getByRole("searchbox", { name: "Interact with…" });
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
    ).toContainText("→");

    await link.click();
    await expect(page).toHaveURL(new RegExp(`/node/${qt}#h-stellar$`));
    const list = page.getByRole("region", { name: "Interactions" });
    await expect(list.getByRole("listitem").filter({ hasText: `Stellar nuclear fusion ${stamp}` })).toContainText("←");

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
    await expect(page.getByRole("region", { name: "Interactions" })).toContainText("No interactions yet");
  } finally {
    await cleanup(page, stamp);
  }
});

test("interact can create a quark in a new hadron", async ({ page }) => {
  const s = stamp + 1;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Create ${s}`, "field");
    const hadron = await makeNode(`Matrices ${s}`, "topic", field);
    const q = await makeNode(`Eigenvalues ${s}`, "concept", hadron);
    await page.goto(`/node/${q}`);
    await page.waitForLoadState("networkidle");
    await page.locator(".bn-editor").first().click();
    await page.keyboard.type(`Uses the trace ${s}`);
    for (let i = 0; i < `trace ${s}`.length; i++) await page.keyboard.press("Shift+ArrowLeft");
    await page.getByRole("button", { name: "Interact" }).click();
    const picker = page.getByRole("dialog", { name: "Interact" });
    await picker.getByRole("button", { name: "Quark…" }).click();
    await picker.getByRole("searchbox", { name: "Which hadron?" }).fill(`Traces ${s}`);
    await picker.getByRole("button", { name: `New hadron “Traces ${s}”` }).click();

    await expect(page.locator(".bn-editor .gauge-link")).toHaveText(`trace ${s}`);
    await waitSaved(page);
    const { data: made } = await admin().from("nodes").select("level, parent_id").eq("title", `trace ${s}`).single();
    const { data: newHadron } = await admin().from("nodes").select("id, level, parent_id").eq("title", `Traces ${s}`).single();
    expect(newHadron).toMatchObject({ level: "topic", parent_id: field });
    expect(made).toEqual({ level: "concept", parent_id: newHadron!.id });
    await expect(page.getByRole("region", { name: "Interactions" })).toContainText(`trace ${s}`);
  } finally {
    await cleanup(page, s);
  }
});

test("hovering highlighted words shows where the particle lives", async ({ page }) => {
  const s = stamp + 40;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Where ${s}`, "field");
    const hadron = await makeNode(`Matrices ${s}`, "topic", field);
    const eig = await makeNode(`Eigenvalues ${s}`, "concept", hadron);
    const nl = { type: "nodeLink", props: { targetId: eig, targetBlockId: "", label: "x" }, content: [{ type: "text", text: "the spectrum", styles: {} }] };
    const q = await makeNode(`Trace ${s}`, "concept", hadron, [{ type: "paragraph", props: {}, content: [{ type: "text", text: "Sum of ", styles: {} }, nl], children: [] }]);
    await page.goto(`/node/${q}`);
    await page.waitForLoadState("networkidle");
    await page.locator(".bn-editor .gauge-link", { hasText: "the spectrum" }).hover();
    const card = page.getByRole("tooltip");
    await expect(card).toContainText(`Eigenvalues ${s}`);
    await expect(card).toContainText(`E2E Where ${s} › Matrices ${s}`);
    await expect(card).toContainText("Quark");
    await page.mouse.move(5, 5);
    await expect(card).toHaveCount(0);
  } finally {
    await cleanup(page, s);
  }
});
