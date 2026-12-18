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
    const kind = page.locator("main[data-kind]:visible");

    await page.goto(`/node/${q}`);
    await expect(kind).toHaveAttribute("data-kind", "quark");
    await page.waitForLoadState("networkidle");
    await page.getByRole("main").getByRole("button", { name: /^Options for/ }).click();
    await page.getByRole("menuitem", { name: "Deconfine" }).click();
    await expect(page.getByRole("status").filter({ hasText: `Deconfined Pauli ${s} · ⌘Z to undo` })).toBeVisible({ timeout: 15_000 });
    await expect(kind).toHaveAttribute("data-kind", "lepton", { timeout: 15_000 });

    await page.locator("body").click({ position: { x: 5, y: 300 } }); // nothing editable focused
    await undoKey(page);
    await expect(page.getByRole("status").filter({ hasText: "Undone" })).toBeVisible({ timeout: 15_000 });
    await expect(kind).toHaveAttribute("data-kind", "quark", { timeout: 15_000 });
    expect(await parentOf(`Pauli ${s}`)).toEqual({ level: "concept", parent_id: hadron });

    // In the note, ⌘Z undoes typing and leaves the structure alone
    const editor = page.locator(".bn-editor").first();
    await editor.click();
    await page.keyboard.type("abc");
    await waitSaved(page);
    await undoKey(page);
    await expect(editor).not.toContainText("abc");
    await expect(kind).toHaveAttribute("data-kind", "quark");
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
    await expect(page.getByRole("status").filter({ hasText: "Move its 1 quark out first." })).toBeVisible();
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

test("the ⋯ menu adds, renames, sets a symbol and deletes", async ({ page }) => {
  const s = stamp + 5;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Menu ${s}`, "field");
    const h = await makeNode(`Hmenu ${s}`, "topic", field);
    await page.goto(`/node/${h}`);
    await page.waitForLoadState("networkidle");
    const more = (t: string) => bar(page).getByRole("button", { name: `More for ${t}` });
    const menu = page.getByRole("menu");

    // What fits inside a hadron, then the rest
    await row(page, `Hmenu ${s}`).hover();
    await more(`Hmenu ${s}`).click();
    await expect(menu.getByRole("menuitem")).toHaveText(["Add quark", "Add neutrino", "Rename", "Symbol", "Tunnel to…", "Delete"]);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);

    // Rename in place; ⌘Z in the box doesn't undo anything structural
    await more(`Hmenu ${s}`).click();
    await menu.getByRole("menuitem", { name: "Rename" }).click();
    const box = bar(page).getByRole("textbox", { name: `Rename Hmenu ${s}` });
    await expect(box).toBeFocused();
    await box.fill(`Hrenamed ${s}`);
    await undoKey(page);
    await box.fill(`Hrenamed ${s}`);
    await box.press("Enter");
    await expect.poll(async () => (await admin().from("nodes").select("title").eq("id", h).single()).data?.title).toBe(`Hrenamed ${s}`);
    await expect(row(page, `Hrenamed ${s}`)).toBeVisible();

    // Symbol: LaTeX with a preview
    await row(page, `Hrenamed ${s}`).hover();
    await more(`Hrenamed ${s}`).click();
    await menu.getByRole("menuitem", { name: "Symbol" }).click();
    const sym = page.getByRole("dialog", { name: "Symbol" });
    await sym.getByRole("textbox", { name: "LaTeX" }).fill("\\psi");
    await expect(sym.getByTestId("symbol-preview").locator(".katex")).toBeVisible();
    await sym.getByRole("button", { name: "Done" }).click();
    await expect.poll(async () => (await admin().from("nodes").select("symbol").eq("id", h).single()).data?.symbol).toBe("\\psi");

    // Add a quark through the menu
    await row(page, `Hrenamed ${s}`).hover();
    await more(`Hrenamed ${s}`).click();
    await menu.getByRole("menuitem", { name: "Add quark" }).click();
    const create = page.getByRole("dialog", { name: `New quark in Hrenamed ${s}` });
    await create.getByLabel("Name").fill(`Qmenu ${s}`);
    await create.getByRole("button", { name: "Add quark" }).click();
    await expect(row(page, `Qmenu ${s}`)).toBeVisible({ timeout: 15_000 });

    // Delete in red: a particle with things inside asks first, and Cancel keeps it all
    const sure = page.getByRole("alertdialog", { name: "Are you sure?" });
    await row(page, `Hrenamed ${s}`).hover();
    await more(`Hrenamed ${s}`).click();
    const del = menu.getByRole("menuitem", { name: "Delete" });
    await expect(del).toHaveClass(/--bad/);
    await del.click();
    await expect(sure).toContainText(`Qmenu ${s}`);
    await expect(sure.getByRole("button", { name: /^Delete all/ })).toBeEnabled();
    await sure.getByRole("button", { name: "Cancel" }).click();
    await expect(sure).toHaveCount(0);
    await expect(row(page, `Hrenamed ${s}`)).toBeVisible();

    // Delete the empty quark, after confirming
    await row(page, `Qmenu ${s}`).hover();
    await more(`Qmenu ${s}`).click();
    await menu.getByRole("menuitem", { name: "Delete" }).click();
    await sure.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(row(page, `Qmenu ${s}`)).toHaveCount(0, { timeout: 15_000 });
    expect((await admin().from("nodes").select("id").eq("title", `Qmenu ${s}`)).data).toEqual([]);

    // Saying yes takes what's inside as well; here from the particle's own page
    const inner = await makeNode(`Inner ${s}`, "concept", h);
    const deepest = await makeNode(`Deepest ${s}`, "detail", inner);
    await page.goto(`/node/${h}`);
    await page.locator("main").getByRole("button", { name: /^Options for/ }).click();
    await menu.getByRole("menuitem", { name: "Delete" }).click();
    await expect(sure).toContainText(`Deepest ${s}`);
    await sure.getByRole("button", { name: /^Delete all/ }).click();
    await expect(page).not.toHaveURL(new RegExp(h), { timeout: 15_000 });
    expect((await admin().from("nodes").select("id").in("id", [h, inner, deepest])).data).toEqual([]);
    await expect(row(page, `Hrenamed ${s}`)).toHaveCount(0, { timeout: 15_000 });
  } finally {
    await cleanup(page, s);
  }
});
