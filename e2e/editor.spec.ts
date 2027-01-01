import { expect, test, type Page } from "@playwright/test";
import { cleanup, interactions, makeNode, setTheme, signIn, waitSaved } from "./helpers";

const stamp = Date.now();
const para = (text: string) => ({ type: "paragraph", props: {}, content: [{ type: "text", text, styles: {} }], children: [] });

/** A quark page whose note holds the given paragraphs; returns once the editor is ready. */
async function quarkPage(page: Page, s: number, paragraphs: string[]) {
  const field = await makeNode(`E2E Editor ${s}`, "field");
  const hadron = await makeNode(`Rings ${s}`, "topic", field);
  const q = await makeNode(`Ideals ${s}`, "concept", hadron, paragraphs.map(para));
  await page.goto(`/node/${q}`);
  await page.waitForLoadState("networkidle");
  return q;
}

test("Interact sits inside the selection toolbar", async ({ page }) => {
  const s = stamp + 1;
  await signIn(page);
  try {
    await quarkPage(page, s, ["every ideal is a kernel"]);
    await page.getByText("kernel").dblclick();
    const toolbar = page.locator(".bn-formatting-toolbar");
    await expect(toolbar).toBeVisible();
    const button = page.getByRole("button", { name: /Interact$/ });
    // It grows as it appears: measure it at its full size.
    await toolbar.evaluate((e) => Promise.all(e.getAnimations().map((x) => x.finished)).then(() => undefined));
    const t = (await toolbar.boundingBox())!;
    const b = (await button.boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(t.x);
    expect(b.x + b.width).toBeLessThanOrEqual(t.x + t.width + 0.5);
    expect(b.y).toBeGreaterThanOrEqual(t.y);
    expect(b.y + b.height).toBeLessThanOrEqual(t.y + t.height + 0.5);
    expect(await button.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
  } finally {
    await cleanup(page, s);
  }
});

test("inline code from the toolbar button", async ({ page }) => {
  const s = stamp + 2;
  await signIn(page);
  try {
    await quarkPage(page, s, ["call ker on it"]);
    await page.getByText("call ker on it").click({ position: { x: 1, y: 8 } });
    for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
    for (let i = 0; i < 3; i++) await page.keyboard.press("Shift+ArrowRight");
    await page.getByRole("button", { name: "Inline code" }).click();
    await expect(page.locator(".bn-editor code")).toHaveText("ker");
    await page.getByRole("button", { name: "Inline code" }).click();
    await expect(page.locator(".bn-editor code")).toHaveCount(0);

    // Backticks stay plain text
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("use `x` here");
    await expect(page.locator(".bn-editor").first()).toContainText("use `x` here");
    await expect(page.locator(".bn-editor code")).toHaveCount(0);
  } finally {
    await cleanup(page, s);
  }
});

test("inline math: type LaTeX with a live preview beside it", async ({ page }) => {
  const s = stamp + 3;
  await signIn(page);
  try {
    await quarkPage(page, s, ["the norm is"]);
    page.on("dialog", (d) => {
      throw new Error(`unexpected browser dialog: ${d.message()}`);
    });
    await page.getByText("the norm is").click();
    await page.keyboard.press("End");
    await page.keyboard.type(" /inline math");
    await page.keyboard.press("Enter");
    const box = page.getByRole("dialog", { name: "Inline math" });
    const input = box.getByRole("textbox", { name: "LaTeX" });
    await expect(input).toBeFocused();
    await page.keyboard.type("x^2");
    const preview = box.getByTestId("math-preview");
    await expect(preview.locator(".katex")).toBeVisible();
    const i = (await input.boundingBox())!;
    expect((await preview.boundingBox())!.x).toBeGreaterThanOrEqual(i.x + i.width);
    await page.keyboard.press("Enter");
    await expect(box).toHaveCount(0);
    const editor = page.locator(".bn-editor").first();
    await expect(editor.locator(".katex")).toHaveCount(1);
    await page.keyboard.type(" done");
    await expect(editor).toContainText("done");
    expect(await editor.locator("p").first().evaluate((p) => p.textContent!.trim().endsWith("done"))).toBe(true);

    // Clicking it opens the box; Escape keeps the old LaTeX
    await editor.locator(".katex").click();
    await expect(input).toHaveValue("x^2");
    await input.fill("y");
    await page.keyboard.press("Escape");
    await expect(box).toHaveCount(0);
    await editor.locator(".katex").click();
    await expect(input).toHaveValue("x^2");
    await page.keyboard.press("Escape");

    // A new one cancelled with Escape leaves nothing behind
    await page.getByText("done").click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/inline math");
    await page.keyboard.press("Enter");
    await expect(input).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(editor.locator(".katex")).toHaveCount(1);
    await expect(editor.getByText("New equation")).toHaveCount(0);

    // $…$ is the same without the menu; \\$ is a dollar sign
    await page.keyboard.type("so $y^2$ holds, for \\$5");
    await expect(editor.locator(".katex")).toHaveCount(2);
    await expect(editor).toContainText("holds, for $5");
    await page.keyboard.press("Enter");
    await page.keyboard.type("$$z^2$$and on");
    await expect(editor.locator(".katex-display")).toHaveCount(1);
    await expect(editor).toContainText("and on");
    await page.keyboard.press("Enter");

    // Amounts are just text
    await page.keyboard.type("costs $5 and $10 today");
    await expect(editor).toContainText("costs $5 and $10 today");
    await expect(editor.locator(".katex")).toHaveCount(3);
  } finally {
    await cleanup(page, s);
  }
});

test("tabs: switch, rename, add, delete; links inside count", async ({ page }) => {
  const s = stamp + 4;
  await signIn(page);
  try {
    const q = await quarkPage(page, s, ["intro"]);
    await makeNode(`Kernel ${s}`, "concept", await makeNode(`E2E Maps ${s}`, "field"));
    const editor = page.locator(".bn-editor").first();
    await page.getByText("intro").click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/tabs");
    await page.keyboard.press("Enter");
    const bar = page.getByRole("tablist", { name: "Tabs" });
    await expect(bar.getByRole("tab")).toHaveText(["Tab 1", "Tab 2", "Tab 3"]);
    await page.keyboard.type("an ideal absorbs products");

    await bar.getByRole("tab", { name: "Tab 2" }).click();
    await expect(editor.getByText("an ideal absorbs products")).toBeHidden();
    await editor.locator(".bn-block-outer:visible", { has: page.locator("[data-content-type='paragraph']") }).last().click();
    await page.keyboard.type("even integers in Z");
    await bar.getByRole("tab", { name: "Tab 3" }).click();
    await expect(editor.getByText("even integers in Z")).toBeHidden();

    // ⌘Z after switching undoes typing, not the switch
    await bar.getByRole("tab", { name: "Tab 2" }).click();
    await editor.getByText("even integers in Z").click();
    await page.keyboard.press("End");
    await page.keyboard.type(" zz");
    await bar.getByRole("tab", { name: "Tab 3" }).click();
    await bar.getByRole("tab", { name: "Tab 2" }).click();
    await editor.getByText("even integers in Z").click();
    await page.keyboard.press("ControlOrMeta+z");
    await expect(editor).not.toContainText("zz");
    await expect(bar.getByRole("tab", { name: "Tab 2" })).toHaveAttribute("aria-selected", "true");

    // Reopens on the same tab
    await bar.getByRole("tab", { name: "Tab 3" }).click();
    await waitSaved(page);
    await page.reload();
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("tab", { name: "Tab 3" })).toHaveAttribute("aria-selected", "true");

    // Right-click: rename or delete
    await page.getByRole("tab", { name: "Tab 3" }).click({ button: "right" });
    await expect(page.getByRole("menu").getByRole("menuitem")).toHaveText(["Rename", "Delete"]);
    await page.getByRole("menuitem", { name: "Rename" }).click();
    await page.getByLabel("Tab name").fill("Lemma");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("tab", { name: "Lemma" })).toBeVisible();

    // Add a tab
    await page.getByRole("button", { name: "Add tab" }).click();
    await page.getByLabel("Tab name").press("Enter");
    await expect(page.getByRole("tab")).toHaveText(["Tab 1", "Tab 2", "Lemma", "Tab 4"]);

    // Deleting a tab with content takes a second press
    await page.getByRole("tab", { name: "Tab 2" }).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByRole("menuitem", { name: "Sure? Delete" }).click();
    await expect(page.getByRole("tab")).toHaveText(["Tab 1", "Lemma", "Tab 4"]);
    await expect(editor).not.toContainText("even integers in Z");

    // Words inside a tab are an interaction like any other
    await page.getByRole("tab", { name: "Tab 1" }).click();
    await editor.getByText("an ideal absorbs products").click();
    await page.keyboard.press("End");
    await page.keyboard.type(" like a kernel");
    for (let i = 0; i < "kernel".length; i++) await page.keyboard.press("Shift+ArrowLeft");
    await page.getByRole("button", { name: /Interact$/ }).click();
    await page.getByRole("searchbox", { name: "Interact with…" }).fill(`Kernel ${s}`);
    await page.getByRole("option", { name: `Kernel ${s}` }).click();
    await expect(await interactions(page)).toContainText(`Kernel ${s}`, { timeout: 15_000 });
    void q;
  } finally {
    await cleanup(page, s);
  }
});

test("contents strip: lines per heading, hover names, click jumps", async ({ page }) => {
  const s = stamp + 5;
  await signIn(page);
  try {
    await page.setViewportSize({ width: 1400, height: 800 });
    const h = (id: string, level: number, text: string) => ({ id, type: "heading", props: { level }, content: [{ type: "text", text, styles: {} }], children: [] });
    const filler = Array.from({ length: 40 }, (_, i) => para(`line ${i} of the long body`));
    const field = await makeNode(`E2E Contents ${s}`, "field");
    const hadron = await makeNode(`Fields ${s}`, "topic", field);
    const q = await makeNode(`Galois ${s}`, "concept", hadron, [h("h1", 1, "Extensions"), ...filler.slice(0, 20), h("h2", 2, "Automorphisms"), ...filler.slice(20), h("h3", 3, "The correspondence"), para("end")]);
    await page.goto(`/node/${q}`);
    await page.waitForLoadState("networkidle");
    const strip = page.getByRole("navigation", { name: "Contents" });
    await expect(strip.getByTestId("contents-line")).toHaveCount(3);
    await strip.hover();
    await expect(strip.getByRole("button")).toHaveText(["Extensions", "Automorphisms", "The correspondence"]);
    if (process.env.SHOTS) await page.screenshot({ path: "docs/superpowers/screenshots/round5-contents.png" });
    await strip.getByRole("button", { name: "The correspondence" }).click();
    const target = page.locator('.bn-editor [data-id="h3"]').first();
    await expect(target).toBeInViewport();
    expect(await target.evaluate((e) => e.getAnimations().length)).toBeGreaterThan(0);

    // Narrow windows: no strip
    await page.setViewportSize({ width: 1000, height: 800 });
    await expect(strip).toBeHidden();

    // One heading: no strip
    const one = await makeNode(`Single ${s}`, "concept", hadron, [h("x1", 1, "Only"), para("text")]);
    await page.setViewportSize({ width: 1400, height: 800 });
    await page.goto(`/node/${one}`);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("navigation", { name: "Contents" })).toHaveCount(0);
  } finally {
    await cleanup(page, s);
  }
});

test("tabs: Backspace and Shift-Tab never move text out of sight", async ({ page }) => {
  const s = stamp + 6;
  await signIn(page);
  try {
    await quarkPage(page, s, ["intro"]);
    const editor = page.locator(".bn-editor").first();
    await page.getByText("intro").click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/tabs");
    await page.keyboard.press("Enter");
    await page.keyboard.type("first tab words");
    await page.getByRole("tab", { name: "Tab 2" }).click();
    await editor.locator("[data-content-type='paragraph']:visible").last().click();
    await page.keyboard.type("second tab words");

    // Backspace at the start of a tab's first line keeps the words in this tab
    await page.keyboard.press("Home");
    for (let i = 0; i < "second tab words".length; i++) await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Backspace");
    await expect(editor.getByText("second tab words")).toBeVisible();

    // Shift-Tab keeps it in the tab too, on the first line and on a later one
    await page.keyboard.press("Shift+Tab");
    await expect(editor.getByText("second tab words")).toBeVisible();
    await editor.getByText("second tab words").click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("later line");
    await page.keyboard.press("Shift+Tab");
    await expect(editor.getByText("later line")).toBeVisible();
    await page.getByRole("tab", { name: "Tab 1" }).click();
    await expect(editor.getByText("first tab words")).toBeVisible();
    await expect(editor.getByText("second tab words")).toBeHidden();

    // Undo still works afterwards
    await page.getByRole("tab", { name: "Tab 2" }).click();
    await editor.getByText("second tab words").click();
    await page.keyboard.press("End");
    await page.keyboard.type(" qq");
    await page.keyboard.press("ControlOrMeta+z");
    await expect(editor).not.toContainText("qq");
  } finally {
    await cleanup(page, s);
  }
});

test("tabs: Enter on empty lines, then Backspace, stays inside the tab", async ({ page }) => {
  const s = stamp + 7;
  await signIn(page);
  try {
    await quarkPage(page, s, ["intro"]);
    const editor = page.locator(".bn-editor").first();
    await page.getByText("intro").click();
    await page.keyboard.press("End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/tabs");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter"); // an empty tab, too
    await page.keyboard.type("first");
    for (let i = 0; i < 4; i++) await page.keyboard.press("Enter");
    await page.keyboard.type("after the gap");
    // The tab (by place) that holds a line, or -1 when it has left the tabs
    const tabOf = (text: string) =>
      editor.getByText(text).evaluate((e) => {
        const tab = e.closest('.bn-block:has(> .node-tab)')?.closest(".bn-block-outer");
        return tab ? [...tab.parentElement!.children].indexOf(tab) : -1;
      });
    expect(await tabOf("after the gap")).toBe(0);
    // A list in the tab, ended with Enter, carries on in the tab
    await page.keyboard.press("Enter");
    await page.keyboard.type("- item");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.keyboard.type("past the list");
    expect(await tabOf("past the list")).toBe(0);
    // Backspace through an empty later line
    await page.keyboard.press("Enter");
    await page.keyboard.press("Backspace");
    await page.keyboard.type(" still");
    await expect(editor.getByText("past the list")).toBeVisible();
    expect(await tabOf("still")).toBe(0);
    await expect(editor.getByText("still")).toBeVisible();
    if (process.env.TABS_SHOT) {
      await page.screenshot({ path: `${process.env.TABS_SHOT}-dark.png` });
      await waitSaved(page);
      await setTheme(page, "light");
      await page.reload();
      await page.getByRole("tab", { name: "Tab 2" }).hover();
      await page.screenshot({ path: `${process.env.TABS_SHOT}-light.png` });
    }
  } finally {
    await cleanup(page, s);
  }
});

test("a code block's text is readable in both themes", async ({ page }) => {
  const s = stamp + 8;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Code ${s}`, "field");
    const q = await makeNode(`Code ${s}`, "concept", field, [
      { type: "codeBlock", props: { language: "python" }, content: [{ type: "text", text: "print(42)", styles: {} }], children: [] },
    ]);
    await page.goto(`/node/${q}`);
    const block = page.locator('.bn-block-content[data-content-type="codeBlock"]');
    for (const theme of ["dark", "light"] as const) {
      await setTheme(page, theme);
      await page.reload();
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      await expect(block).toContainText("print(42)");
      // Painted, because a mixed colour is not reported as plain rgb()
      const [ink, ground] = await block.evaluate((e) => {
        const ctx = document.createElement("canvas").getContext("2d")!;
        return [getComputedStyle(e.querySelector("code")!).color, getComputedStyle(e).backgroundColor].map((c) => {
          ctx.fillStyle = c;
          ctx.fillRect(0, 0, 1, 1);
          const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
          return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        });
      });
      if (theme === "dark") expect(ink - ground).toBeGreaterThan(0.6);
      else expect(ground - ink).toBeGreaterThan(0.6);
      if (process.env.CODE_SHOT) await page.screenshot({ path: `${process.env.CODE_SHOT}-${theme}.png` });
    }
    await setTheme(page, "dark");
  } finally {
    await cleanup(page, s);
  }
});
