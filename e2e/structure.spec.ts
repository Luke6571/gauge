import { expect, test, type Page } from "@playwright/test";
import { admin, cleanup, makeNode, signIn, waitSaved } from "./helpers";

const stamp = Date.now() + 500_000;
const undoKey = (page: Page) => page.keyboard.press("ControlOrMeta+z");
const parentOf = async (title: string) => (await admin().from("nodes").select("level, parent_id").eq("title", title).single()).data;

test("⌘Z undoes a move, not typing", async ({ page }) => {
  const s = stamp + 1;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Undo ${s}`, "field");
    const hadron = await makeNode(`Spin ${s}`, "topic", field);
    const q = await makeNode(`Pauli ${s}`, "concept", hadron);
    const kind = page.locator("main").getByText(/^(Hadron|Quark|Lepton|Neutrino)$/).first();

    await page.goto(`/node/${q}`);
    await expect(kind).toHaveText("Quark");
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: "Deconfine" }).click();
    await expect(page.getByRole("status").filter({ hasText: `Deconfined Pauli ${s} · ⌘Z to undo` })).toBeVisible({ timeout: 15_000 });
    await expect(kind).toHaveText("Lepton", { timeout: 15_000 });

    await page.locator("body").click({ position: { x: 5, y: 300 } }); // nothing editable focused
    await undoKey(page);
    await expect(page.getByRole("status").filter({ hasText: "Undone" })).toBeVisible({ timeout: 15_000 });
    await expect(kind).toHaveText("Quark", { timeout: 15_000 });
    expect(await parentOf(`Pauli ${s}`)).toEqual({ level: "concept", parent_id: hadron });

    // In the note, ⌘Z undoes typing and leaves the structure alone
    const editor = page.locator(".bn-editor").first();
    await editor.click();
    await page.keyboard.type("abc");
    await waitSaved(page);
    await undoKey(page);
    await expect(editor).not.toContainText("abc");
    await expect(kind).toHaveText("Quark");
    expect(await parentOf(`Pauli ${s}`)).toEqual({ level: "concept", parent_id: hadron });
  } finally {
    await cleanup(page, s);
  }
});
