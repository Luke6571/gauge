import { expect, test, type Page } from "@playwright/test";
import { admin, cleanup, groundLuminance, inkLuminance, makeNode, setTheme, signIn, waitSaved } from "./helpers";

const stamp = Date.now();
const para = (text: string) => ({ type: "paragraph", props: {}, content: text ? [{ type: "text", text, styles: {} }] : [], children: [] });

/** A lepton's page with a line of text and an empty one after it. */
async function open(page: Page, s: number, content: unknown[] = [para("Before"), para("")]) {
  const field = await makeNode(`E2E Lattice ${s}`, "field");
  const id = await makeNode(`Zoo ${s}`, "concept", field, content);
  await page.goto(`/node/${id}`);
  await page.waitForLoadState("networkidle");
  return id;
}
async function makeLattice(page: Page) {
  await page.getByText("Before", { exact: true }).click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/lattice");
  await page.getByRole("option", { name: /Lattice/ }).first().click();
  await expect(grid(page)).toBeVisible();
}
const grid = (page: Page) => page.getByRole("grid");
const cell = (page: Page, name: string, n = 0) => grid(page).getByRole("gridcell", { name, exact: true }).nth(n);
const names = (page: Page) => grid(page).getByRole("gridcell", { name: "Name", exact: true }).allInnerTexts().then((t) => t.map((x) => x.trim()));
async function addColumn(page: Page, type: string, name?: string) {
  await page.getByRole("button", { name: "Add observable" }).click();
  await page.getByRole("dialog", { name: "New observable" }).getByRole("button", { name: type, exact: false }).filter({ hasText: new RegExp(`${type.replace(/[&]/g, "\\$&")}$`) }).click();
  const menu = page.getByRole("dialog", { name: /^Column/ });
  await expect(menu).toBeVisible();
  if (name) await menu.getByLabel("Column name").fill(name);
  return menu;
}
async function fillNames(page: Page, list: string[]) {
  await cell(page, "Name").click();
  await page.keyboard.type(list[0]);
  await page.keyboard.press("Enter");
  for (const n of list.slice(1)) {
    await page.getByRole("button", { name: "+ New row" }).click();
    await expect(grid(page).locator("textarea")).toBeFocused();
    await page.keyboard.type(n);
    await page.keyboard.press("Enter");
  }
}
async function scene(page: Page, n: number, body: (s: number, id: string) => Promise<void>, content?: unknown[]) {
  const s = stamp + n * 100_000_000;
  await signIn(page);
  try {
    await body(s, await open(page, s, content));
  } finally {
    await cleanup(page, s);
  }
}
const noteOf = async (id: string) => (await admin().from("notes").select("content, plain_text").eq("node_id", id).single()).data as { content: { type: string; content?: { text: string }[] }[]; plain_text: string };

test("a new lattice has one Name column; rows, columns, sort and filter survive a reload", async ({ page }) => {
  await scene(page, 1, async (_s, id) => {
    await makeLattice(page);
    await expect(grid(page).getByRole("columnheader")).toHaveCount(1);
    await expect(grid(page).getByRole("gridcell")).toHaveCount(1);
    await fillNames(page, ["Muon", "Electron", "Tau"]);

    await addColumn(page, "Number", "Rest mass");
    await page.keyboard.press("Escape");
    for (const [i, v] of ["105.7", "0.511", "1777"].entries()) {
      await cell(page, "Rest mass", i).click();
      await page.keyboard.type(v);
      await page.keyboard.press("Enter");
    }
    const f = await addColumn(page, "Formula", "Double");
    await f.getByRole("textbox", { name: "Formula" }).fill('prop("Rest mass") * 2');
    await expect(f.getByText("First row: 211.4")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(cell(page, "Double", 1)).toHaveText("1.022");

    const idMenu = await addColumn(page, "ID");
    await idMenu.getByLabel("Prefix").fill("PZ");
    await page.keyboard.press("Escape");
    await expect(cell(page, "ID", 2)).toHaveText("PZ-3");

    // Renaming a column keeps its formulas.
    await grid(page).getByRole("button", { name: "Rest mass" }).click();
    await page.getByLabel("Column name").fill("Mass");
    await page.keyboard.press("Escape");
    await expect(cell(page, "Double", 1)).toHaveText("1.022");

    await grid(page).getByRole("button", { name: "Mass" }).click();
    await page.getByRole("button", { name: "Sort ascending" }).click();
    await expect.poll(() => names(page)).toEqual(["Electron", "Muon", "Tau"]);
    await page.getByRole("button", { name: /^Filter/ }).click();
    const panel = page.getByRole("dialog", { name: "Filter" });
    await panel.getByRole("button", { name: "+ Add rule" }).click();
    await panel.getByLabel("Filter column").selectOption({ label: "Mass" });
    await panel.getByLabel("Filter rule").selectOption({ label: ">" });
    await panel.getByLabel("Filter value").fill("1");
    await expect.poll(() => names(page)).toEqual(["Muon", "Tau"]);
    await page.keyboard.press("Escape");
    await expect(page.getByText("1 row hidden by the filter")).toBeVisible();

    // A new row stays in sight although the filter would hide it.
    await page.getByRole("button", { name: "+ New row" }).click();
    await page.keyboard.type("Quark");
    await page.keyboard.press("Enter");
    await expect.poll(() => names(page)).toEqual(["Muon", "Tau", "Quark"]);
    await waitSaved(page);
    await page.reload();
    await expect.poll(() => names(page)).toEqual(["Muon", "Tau"]);
    expect((await noteOf(id)).plain_text).toContain("Name: Electron; Mass: 0.511; Double: 1.022; ID: PZ-2");
  });
});

test("every kind of observable", async ({ page }) => {
  await scene(page, 2, async () => {
    await makeLattice(page);
    await fillNames(page, ["One"]);
    for (const t of ["Text", "Select", "Multi-select", "Status", "Date", "Person", "Files & media", "Checkbox", "URL", "Email"]) {
      await addColumn(page, t);
      await page.keyboard.press("Escape");
      await expect(grid(page).getByRole("columnheader").last()).toContainText(t);
    }
    const choose = async (col: string, ...words: string[]) => {
      await cell(page, col).click();
      for (const w of words) {
        await page.getByRole("dialog", { name: col }).getByRole("textbox").fill(w);
        await page.keyboard.press("Enter");
      }
      if (col === "Multi-select" || col === "Person") await page.keyboard.press("Escape");
      await expect(cell(page, col)).toHaveText(words.join(""));
    };
    await choose("Select", "red");
    await choose("Multi-select", "up", "down");
    await choose("Status", "Done");
    await choose("Person", "Ana", "Bo");
    await cell(page, "Date").click();
    await page.getByLabel("Date", { exact: true }).last().fill("2026-12-08");
    await page.keyboard.press("Escape");
    await expect(cell(page, "Date")).toHaveText("8 Dec 2026");
    await cell(page, "Checkbox").getByRole("checkbox").click();
    await expect(cell(page, "Checkbox").getByRole("checkbox")).toBeChecked();
    for (const [col, v] of [["URL", "example.com"], ["Email", "a@b.com"]]) {
      await cell(page, col).click();
      await page.keyboard.type(v);
      await page.keyboard.press("Enter");
    }
    await expect(cell(page, "URL").getByRole("link")).toHaveAttribute("href", "https://example.com/");
    await expect(cell(page, "Email").getByRole("link")).toHaveAttribute("href", "mailto:a@b.com");

    await cell(page, "Files & media").click();
    await page.getByRole("dialog", { name: "Files & media" }).locator("input[type=file]").setInputFiles("e2e/fixtures/sample.pdf");
    await expect(cell(page, "Files & media").getByRole("link", { name: "sample.pdf" })).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press("Escape");
    await waitSaved(page);
    await page.reload();
    await expect(cell(page, "Files & media").getByRole("link")).toHaveAttribute("href", /\/api\/files\//);
    await expect(cell(page, "Person")).toHaveText("AnaBo");
    await expect(cell(page, "Checkbox").getByRole("checkbox")).toBeChecked();

    // An address that isn't the web is only words.
    await cell(page, "URL").click({ position: { x: 150, y: 10 } });
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("javascript:alert(1)");
    await page.keyboard.press("Enter");
    await expect(cell(page, "URL")).toHaveText("javascript:alert(1)");
    await expect(cell(page, "URL").getByRole("link")).toHaveCount(0);

    // Changing a type that would lose something asks first.
    await grid(page).getByRole("button", { name: "Select", exact: true }).click();
    await page.getByRole("dialog", { name: "Column Select" }).getByLabel("Type").selectOption({ label: "Number" });
    await page.getByRole("button", { name: "Keep as it is" }).click();
    await page.keyboard.press("Escape");
    await expect(cell(page, "Select")).toHaveText("red");
  });
});

test("tables are tabs, each its own", async ({ page }) => {
  await scene(page, 3, async () => {
    await makeLattice(page);
    await fillNames(page, ["One"]);
    await page.getByRole("button", { name: "Add table" }).click();
    await page.getByLabel("Table name").fill("Experiments");
    await page.keyboard.press("Enter");
    await expect.poll(() => names(page)).toEqual([""]);
    await fillNames(page, ["CERN"]);
    await page.getByRole("tab", { name: "Table 1" }).click();
    await expect.poll(() => names(page)).toEqual(["One"]);
    await waitSaved(page);
    await page.reload();
    await page.getByRole("tab", { name: "Experiments" }).click();
    await expect.poll(() => names(page)).toEqual(["CERN"]);
    await page.getByRole("tab", { name: "Experiments" }).click({ button: "right" });
    await page.getByRole("dialog", { name: "Table" }).getByRole("button", { name: "Delete" }).click();
    await page.getByRole("dialog", { name: "Table" }).getByRole("button", { name: "Sure? Delete" }).click();
    await expect.poll(() => names(page)).toEqual(["One"]);
    await expect(page.getByRole("tab")).toHaveCount(1);
  });
});

test("keys in a lattice never touch the note's text, and ⌘Z undoes", async ({ page }) => {
  await scene(page, 4, async (_s, id) => {
    await makeLattice(page);
    await fillNames(page, ["One", "Two"]);
    await cell(page, "Name").focus();
    await page.keyboard.press("ArrowDown");
    await expect(cell(page, "Name", 1)).toBeFocused();
    await page.evaluate(() => navigator.clipboard?.writeText("PASTED").catch(() => {}));
    await page.keyboard.press("ControlOrMeta+v");
    await page.keyboard.press("Backspace");
    await expect.poll(() => names(page)).toEqual(["One", ""]);
    await expect(page.getByText("Before", { exact: true })).toBeVisible();
    await page.keyboard.press("ControlOrMeta+z");
    await expect.poll(() => names(page)).toEqual(["One", "Two"]);
    await cell(page, "Name").hover();
    await grid(page).getByRole("button", { name: "Row menu" }).first().click();
    await page.getByRole("dialog", { name: "Row" }).getByRole("button", { name: "Delete" }).click();
    await expect.poll(() => names(page)).toEqual(["Two"]);
    await page.keyboard.press("ControlOrMeta+z");
    await expect.poll(() => names(page)).toEqual(["One", "Two"]);
    await cell(page, "Name").click();
    await page.keyboard.type(" more");
    await page.keyboard.press("Escape");
    await expect.poll(() => names(page)).toEqual(["One", "Two"]);
    await waitSaved(page);
    const note = await noteOf(id);
    expect(note.content.map((b) => b.type)).toContain("lattice");
    expect(note.plain_text).not.toContain("PASTED");
    expect(note.content[0].content?.[0].text).toBe("Before");
  });
});

test("leaving the page in the middle of a cell keeps it", async ({ page }) => {
  await scene(page, 5, async (s, id) => {
    await makeLattice(page);
    await cell(page, "Name").click();
    await page.keyboard.type("Half typed");
    await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: `E2E Lattice ${s}` }).click();
    await page.waitForURL((u) => !u.pathname.endsWith(id));
    await expect.poll(async () => (await noteOf(id)).plain_text, { timeout: 15_000 }).toContain("Half typed");
  });
});

/** A lattice of `rows` rows by ten columns, ready-made. */
function bigLattice(rows: number) {
  const types = ["text", "number", "text", "number", "checkbox", "url", "text", "date", "text", "formula"];
  const columns = types.map((type, i) => ({ id: `c${i}`, name: i ? `C${i}` : "Name", type, ...(type === "formula" ? { formula: "⟦c1⟧ * 2" } : {}) }));
  const cell = (t: string, n: number) => (t === "number" ? n : t === "checkbox" ? n % 2 === 0 : t === "date" ? { start: "2026-12-08" } : `value ${n} of this`);
  const list = Array.from({ length: rows }, (_, n) => ({ id: `r${n}`, n: n + 1, cells: Object.fromEntries(columns.filter((c) => c.type !== "formula").map((c) => [c.id, cell(c.type, n)])) }));
  return { type: "lattice", props: { data: JSON.stringify({ v: 1, tables: [{ id: "t", name: "Big", columns, rows: list, nextN: rows + 1, sorts: [], filter: { join: "and", rules: [] } }] }) }, children: [] };
}

test("500 rows type smoothly and save; the page itself never scrolls sideways", async ({ page }) => {
  await scene(page, 6, async (_s, id) => {
    await expect(grid(page).getByRole("gridcell")).toHaveCount(5000, { timeout: 30_000 });
    await cell(page, "C2").click();
    const t0 = Date.now();
    await page.keyboard.type("abcdefghijklmnopqrst");
    expect(Date.now() - t0).toBeLessThan(3000);
    await page.keyboard.press("Enter");
    await waitSaved(page);
    await expect.poll(async () => (await noteOf(id)).plain_text, { timeout: 15_000 }).toContain("abcdefghijklmnopqrst");
    await page.setViewportSize({ width: 390, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }, [para("Before"), bigLattice(500)]);
});

test("damaged data is shown as such and kept", async ({ page }) => {
  await scene(page, 7, async (_s, id) => {
    await expect(page.getByText("This lattice can't be shown")).toBeVisible();
    await page.getByText("Before", { exact: true }).click();
    await page.keyboard.type("x");
    await waitSaved(page);
    expect(JSON.stringify((await noteOf(id)).content)).toContain("broken");
  }, [para("Before"), { type: "lattice", props: { data: '{"v":9,"what":"broken"}' }, children: [] }]);
});

test("inside a tab, in dark and in light", async ({ page }) => {
  await scene(page, 8, async () => {
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await page.reload();
      await cell(page, "C1").focus();
      const ink = await inkLuminance(cell(page, "C1"));
      const ground = await groundLuminance(cell(page, "C1"));
      expect(Math.abs(ink - ground)).toBeGreaterThan(0.5);
      await page.screenshot({ path: `test-results/lattice-${theme}.png` });
      await page.getByRole("button", { name: "Add observable" }).click();
      await expect(page.getByRole("dialog", { name: "New observable" })).toBeVisible();
      await page.screenshot({ path: `test-results/lattice-${theme}-menu.png` });
      await page.keyboard.press("Escape");
    }
  }, [para("Before"), { type: "tabs", props: {}, children: [{ type: "tab", props: { title: "A" }, children: [bigLattice(4)] }, { type: "tab", props: { title: "B" }, children: [para("other")] }] }]);
});
