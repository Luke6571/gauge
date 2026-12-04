import { expect, test } from "@playwright/test";
import path from "node:path";
import { cleanup, makeNode, signIn, waitSaved } from "./helpers";

const stamp = Date.now();

test("a concept is one page: type, add an equation and an inline PDF", async ({
  page,
}) => {
  await signIn(page);
  try {
    const field = await makeNode(`E2E Physics ${stamp}`, "field");
    const topic = await makeNode(`Quantum Mechanics ${stamp}`, "topic", field);
    const concept = await makeNode(
      `Quantum Tunneling ${stamp}`,
      "concept",
      topic,
    );

    // Sidebar shows the tree and opens to the page
    await page.goto(`/node/${concept}`);
    const sidebar = page.getByRole("complementary", { name: "Particles" });
    await expect(
      sidebar.getByRole("link", { name: `Quantum Tunneling ${stamp}` }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "+ New note" })).toHaveCount(
      0,
    );

    // Type like Notion
    const editor = page.locator(".bn-editor").first();
    await editor.click();
    await page.keyboard.type("## In stellar cores");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Protons tunnel through the Coulomb barrier.");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/equation");
    await page.keyboard.press("Enter");
    await page.locator("textarea").fill("T \\approx e^{-2\\kappa a}");
    await page.locator("textarea").blur();
    await waitSaved(page);

    // Inline PDF via /pdf, typed on the empty line below the equation
    await page.locator('.bn-editor [data-content-type="paragraph"]').last().click();
    await page.keyboard.type("/pdf");
    await page.keyboard.press("Enter");
    await page
      .getByTestId("pdf-block-input")
      .setInputFiles(path.join(__dirname, "fixtures/sample.pdf"));
    await expect(
      page.locator(".bn-editor .react-pdf__Page canvas").first(),
    ).toBeVisible({ timeout: 30_000 });
    await waitSaved(page);

    await page.reload();
    await expect(
      page.getByRole("heading", { name: "In stellar cores" }),
    ).toBeVisible();
    await expect(page.locator(".katex").first()).toBeVisible();
    await expect(
      page.locator(".bn-editor .react-pdf__Page canvas").first(),
    ).toBeVisible({ timeout: 30_000 });
  } finally {
    await cleanup(page, stamp);
  }
});
