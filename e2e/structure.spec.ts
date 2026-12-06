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

const bar = (page: Page) => page.getByRole("complementary", { name: "Particles" });
const row = (page: Page, title: string) => bar(page).locator("li > div").filter({ has: page.getByRole("link", { name: title, exact: true }) });
/** Drag a sidebar row onto another row: its middle (inside), or its top/bottom edge (before/after). */
async function drag(page: Page, from: string, to: string, where: "inside" | "before" | "after") {
  const target = row(page, to);
  const box = (await target.boundingBox())!;
  const y = where === "inside" ? box.height / 2 : where === "before" ? 2 : box.height - 2;
  await row(page, from).dragTo(target, { targetPosition: { x: box.width / 2, y } });
}

test("dragging a neutrino onto a field makes it a lepton, after confirming, and ⌘Z takes it back", async ({ page }) => {
  const s = stamp + 2;
  await signIn(page);
  try {
    const field = await makeNode(`E2E DragF ${s}`, "field");
    const lepton = await makeNode(`Lepto ${s}`, "concept", field);
    const n = await makeNode(`Nu ${s}`, "detail", lepton);
    await page.goto(`/node/${lepton}`);
    await page.waitForLoadState("networkidle");
    await expect(row(page, `Nu ${s}`)).toBeVisible();

    await drag(page, `Nu ${s}`, `E2E DragF ${s}`, "inside");
    const dialog = page.getByRole("dialog", { name: "Change particle?" });
    await expect(dialog).toContainText(`Neutrino Nu ${s} → Lepton Nu ${s}`);
    await expect(dialog).toContainText(`in E2E DragF ${s}`);
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toHaveCount(0);
    expect(await parentOf(`Nu ${s}`)).toEqual({ level: "detail", parent_id: lepton });

    await drag(page, `Nu ${s}`, `E2E DragF ${s}`, "inside");
    await dialog.getByRole("button", { name: "Confirm" }).click();
    await expect(page.getByRole("status").filter({ hasText: `Moved Nu ${s} · ⌘Z to undo` })).toBeVisible({ timeout: 15_000 });
    await expect.poll(() => parentOf(`Nu ${s}`), { timeout: 15_000 }).toEqual({ level: "concept", parent_id: field });

    await page.locator("main").click({ position: { x: 5, y: 5 } });
    await undoKey(page);
    await expect.poll(() => parentOf(`Nu ${s}`), { timeout: 15_000 }).toEqual({ level: "detail", parent_id: lepton });
    void n;
  } finally {
    await cleanup(page, s);
  }
});

test("a hadron with quarks can't be dropped into a hadron", async ({ page }) => {
  const s = stamp + 3;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Refuse ${s}`, "field");
    const h1 = await makeNode(`Hone ${s}`, "topic", field);
    await makeNode(`Htwo ${s}`, "topic", field);
    await makeNode(`Qone ${s}`, "concept", h1);
    await page.goto(`/node/${field}`);
    await page.waitForLoadState("networkidle");
    await drag(page, `Hone ${s}`, `Htwo ${s}`, "inside");
    await expect(page.getByRole("status")).toContainText("Move its 1 quark out first.");
    await expect(page.getByRole("dialog", { name: "Change particle?" })).toHaveCount(0);
    expect(await parentOf(`Hone ${s}`)).toEqual({ level: "topic", parent_id: field });
  } finally {
    await cleanup(page, s);
  }
});

test("reordering in a field needs no confirmation, and rows have no up/down buttons", async ({ page }) => {
  const s = stamp + 4;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Order ${s}`, "field");
    await makeNode(`Alpha ${s}`, "concept", field);
    await makeNode(`Beta ${s}`, "concept", field);
    await page.goto(`/node/${field}`);
    await page.waitForLoadState("networkidle");
    await expect(bar(page).getByRole("button", { name: /^Move .* (up|down)$/ })).toHaveCount(0);
    await drag(page, `Beta ${s}`, `Alpha ${s}`, "before");
    await expect(page.getByRole("dialog", { name: "Change particle?" })).toHaveCount(0);
    const order = async () => {
      const { data } = await admin().from("nodes").select("title, sort_order").like("title", `%${s}`).eq("parent_id", field);
      return (data ?? []).sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)).map((r) => r.title);
    };
    await expect.poll(order, { timeout: 15_000 }).toEqual([`Beta ${s}`, `Alpha ${s}`]);
  } finally {
    await cleanup(page, s);
  }
});
