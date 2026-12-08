import { expect, test, type Page } from "@playwright/test";
import path from "node:path";
import { admin, cleanup, groundLuminance, inkLuminance, makeNode, setTheme, signIn, waitSaved } from "./helpers";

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
    await page.locator(".bn-editor textarea, [role=dialog] textarea").fill("T \\approx e^{-2\\kappa a}");
    await page.locator(".bn-editor textarea, [role=dialog] textarea").blur();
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

test("a field is a folder: a description and its particles, no editor", async ({ page }) => {
  const s = stamp + 1;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Folder ${s}`, "field");
    await page.goto(`/node/${field}`);
    await expect(page.locator(".bn-editor")).toHaveCount(0);
    const description = page.getByRole("textbox", { name: "Description" });
    await description.fill("Waves, operators and measurement.");
    await description.blur();
    // Wait for the save itself, not a fixed time: the dev server can be slow.
    await expect
      .poll(async () => (await admin().from("nodes").select("description").eq("id", field).single()).data?.description, { timeout: 15_000 })
      .toBe("Waves, operators and measurement.");
    await page.reload();
    await expect(page.getByRole("textbox", { name: "Description" })).toHaveValue("Waves, operators and measurement.");

    await page.getByRole("button", { name: "+ Hadron" }).click();
    const box = page.getByRole("dialog", { name: `New hadron in E2E Folder ${s}` });
    await box.getByLabel("Name").fill(`Spin ${s}`);
    await box.getByRole("button", { name: "Add hadron" }).click();
    await expect(page.getByRole("region", { name: "Contents" }).getByRole("link", { name: new RegExp(`Spin ${s}`) })).toBeVisible();
    await expect(page.getByRole("complementary", { name: "Particles" }).getByRole("link", { name: `Spin ${s}` })).toBeVisible();
  } finally {
    await cleanup(page, s);
  }
});

test("palette: ⌘K finds and creates particles from anywhere", async ({ page }) => {
  const s = stamp + 2;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Palette ${s}`, "field");
    const hadron = await makeNode(`Optics ${s}`, "topic", field);
    const quark = await makeNode(`Refraction ${s}`, "concept", hadron);
    await page.goto(`/node/${quark}`);
    const editor = page.locator(".bn-editor").first();
    await editor.click();
    await page.keyboard.type("Snell");
    await page.keyboard.press("ControlOrMeta+k");
    const palette = page.getByRole("dialog", { name: "Search and create" });
    await expect(palette).toBeVisible();
    await expect(editor).not.toContainText("Snellk");

    // Escape closes it
    await page.keyboard.press("Escape");
    await expect(palette).toHaveCount(0);

    // Find an existing particle
    await page.keyboard.press("ControlOrMeta+k");
    await palette.getByRole("combobox").fill(`Optics ${s}`);
    await expect(palette.getByRole("option", { name: new RegExp(`Optics ${s}`) })).toBeVisible();

    // Create a new one inside it
    await palette.getByRole("combobox").fill(`Total internal reflection ${s}`);
    await palette.getByRole("option", { name: /New particle/ }).click();
    await palette.getByRole("combobox").fill(`Optics ${s}`);
    await palette.getByRole("option", { name: new RegExp(`Optics ${s}`) }).click();
    const box = page.getByRole("dialog", { name: `New quark in Optics ${s}` });
    await expect(box.getByLabel("Name")).toHaveValue(`Total internal reflection ${s}`);
    await box.getByRole("button", { name: "Add quark" }).click();
    await expect(page).not.toHaveURL(new RegExp(quark));
    await expect(page.getByRole("textbox", { name: "Title" })).toHaveValue(`Total internal reflection ${s}`);
    await expect(page.getByRole("main").getByText(/^A quark/)).toBeVisible();
  } finally {
    await cleanup(page, s);
  }
});

test("home: a new field with a description and colour shows as a card", async ({ page }) => {
  const s = stamp + 3;
  await signIn(page);
  try {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Your universe" })).toBeVisible();
    const form = page.getByRole("form", { name: "New field" });
    await form.getByLabel("Name").fill(`E2E Optics ${s}`);
    await form.getByLabel("Description (optional)").fill("Light, lenses and waves.");
    await form.getByRole("radio", { name: "Colour 3" }).click();
    await form.getByRole("button", { name: "Add field" }).click();
    const card = page.getByRole("main").getByRole("link", { name: new RegExp(`E2E Optics ${s}`) });
    await expect(card).toContainText("Light, lenses and waves.");
    await card.click();
    await expect(page.getByRole("textbox", { name: "Description" })).toHaveValue("Light, lenses and waves.");
  } finally {
    await cleanup(page, s);
  }
});

test("interactions: the summary follows the text", async ({ page }) => {
  const s = stamp + 4;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Links ${s}`, "field");
    const hadron = await makeNode(`Spin ${s}`, "topic", field);
    const b = await makeNode(`Bloch ${s}`, "concept", hadron);
    const words = { type: "nodeLink", props: { targetId: b, targetBlockId: "", label: `Bloch ${s}` }, content: [{ type: "text", text: "the sphere", styles: {} }] };
    const a = await makeNode(`Pauli ${s}`, "concept", hadron, [{ id: "blk1", type: "paragraph", props: {}, content: [{ type: "text", text: "See ", styles: {} }, words], children: [] }]);
    const { data: type } = await admin().from("link_types").select("id").eq("name", "mentions").single();
    await admin().from("links").insert({ source_id: a, target_id: b, type_id: type!.id, status: "approved", origin: "text", evidence: { text: "the sphere", blockId: "blk1", targetBlockId: "" }, owner_id: process.env.ALLOWED_USER_ID });

    await page.goto(`/node/${a}`);
    const list = page.getByRole("region", { name: "Interactions" });
    const row = list.getByRole("listitem").filter({ hasText: `Bloch ${s}` });
    await expect(row).toContainText("→");
    await expect(list).not.toContainText("by hand");
    await expect(list).not.toContainText("in text");
    await expect(list).not.toContainText("Strong");
    await expect(list.getByRole("button", { name: "+ Add" })).toHaveCount(0);
    await expect(list.getByRole("button", { name: /Remove interaction/ })).toHaveCount(0);

    await page.goto(`/node/${b}`);
    await expect(page.getByRole("region", { name: "Interactions" }).getByRole("listitem").filter({ hasText: `Pauli ${s}` })).toContainText("←");
  } finally {
    await cleanup(page, s);
  }
});

test("half-life: a decaying particle needs two Excites", async ({ page }) => {
  const s = stamp + 5;
  const DAY = 86_400_000;
  // Decay is off unless turned on in Settings.
  const { data: me } = await admin().auth.admin.getUserById(process.env.ALLOWED_USER_ID!);
  const decay = (on: boolean) => admin().auth.admin.updateUserById(me.user!.id, { user_metadata: { decay: on } });
  await decay(true);
  await signIn(page);
  try {
    const field = await makeNode(`E2E Decay ${s}`, "field");
    const hadron = await makeNode(`Waves ${s}`, "topic", field);
    const q = await makeNode(`Tunnelling ${s}`, "concept", hadron);
    await admin().from("nodes").update({ excited_at: new Date(Date.now() - 150 * DAY).toISOString() }).eq("id", q);

    await page.goto("/");
    const decaying = page.getByRole("region", { name: "Decaying" });
    await expect(decaying).toContainText(`Tunnelling ${s}`);

    await page.goto(`/node/${q}`);
    await expect(page.getByText(/Decaying · \d+%/)).toBeVisible();
    await page.getByRole("button", { name: "Excite", exact: true }).click();
    await expect(page.getByRole("button", { name: "Excite (1 of 2)" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: "Excite (1 of 2)" })).toBeVisible();
    await page.getByRole("button", { name: "Excite (1 of 2)" }).click();
    await expect(page.getByRole("status").filter({ hasText: /Excite again on/ })).toBeVisible();

    await admin().from("nodes").update({ excite_pending_at: new Date(Date.now() - 8 * DAY).toISOString() }).eq("id", q);
    await page.reload();
    await page.getByRole("button", { name: "Excite (1 of 2)" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Fully excited" })).toBeVisible();
    await page.goto("/");
    await expect(page.getByRole("region", { name: "Decaying" })).not.toContainText(`Tunnelling ${s}`);
  } finally {
    await decay(me.user!.user_metadata.decay === true);
    await cleanup(page, s);
  }
});

/** Choose from the ⋯ at the top right of the page. */
async function pageMenu(page: Page, item: string) {
  await page.getByRole("main").getByRole("button", { name: /^Options for/ }).click();
  await page.getByRole("menuitem", { name: item, exact: true }).click();
}

test("the sidebar's search finds particles; the page's ⋯ renames in the title", async ({ page }) => {
  const s = stamp + 60;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Search ${s}`, "field");
    const hadron = await makeNode(`Optics ${s}`, "topic", field);
    const q = await makeNode(`Snell ${s}`, "concept", hadron);
    await page.goto(`/node/${field}`);
    await page.waitForLoadState("networkidle");
    const bar = page.getByRole("complementary", { name: "Particles" });
    const search = bar.getByRole("searchbox", { name: "Search particles" });
    await search.fill(`snell ${s}`);
    const found = bar.getByRole("list", { name: "Found particles" });
    await expect(found.getByRole("link")).toHaveCount(1);
    await expect(found).toContainText(`E2E Search ${s} / Optics ${s}`);
    await search.fill(`nothing like this ${s}`);
    await expect(bar.getByText("No matching particles")).toBeVisible();
    await search.press("Escape");
    await expect(search).toHaveValue("");
    await search.fill(`snell ${s}`);
    await search.press("Enter");
    await expect(page).toHaveURL(new RegExp(q), { timeout: 15_000 });
    await expect(search).toHaveValue("");
    await expect(bar.getByRole("link", { name: `Optics ${s}` })).toBeVisible(); // the tree is back

    await pageMenu(page, "Rename");
    await expect(page.getByRole("main").getByLabel("Title")).toBeFocused();
  } finally {
    await cleanup(page, s);
  }
});

test("a symbol shows after the name", async ({ page }) => {
  const s = stamp + 6;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Symbol ${s}`, "field");
    const q = await makeNode(`Planck ${s}`, "concept", field);
    await page.goto(`/node/${q}`);
    await page.waitForLoadState("networkidle");
    // From the ⋯ at the top right of the page
    await pageMenu(page, "Symbol");
    await page.getByRole("textbox", { name: "LaTeX" }).fill("\\hbar");
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.locator("main .katex").first()).toBeVisible();
    await page.reload();
    await expect(page.locator("main .katex").first()).toBeVisible();
    await expect(page.locator("main").getByLabel("Symbol", { exact: true })).toHaveCount(0);
  } finally {
    await cleanup(page, s);
  }
});

test("moves: hadronize, deconfine, tunnel", async ({ page }) => {
  const s = stamp + 7;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Moves ${s}`, "field");
    await makeNode(`E2E Elsewhere ${s}`, "field");
    const hadron = await makeNode(`Spin ${s}`, "topic", field);
    const q = await makeNode(`Pauli ${s}`, "concept", hadron);
    await makeNode(`Sigma x ${s}`, "detail", q);
    const q2 = await makeNode(`Bloch ${s}`, "concept", hadron);
    const kind = page.locator("main").getByText(/^A (hadron|quark|lepton|neutrino)/).first();

    await page.goto(`/node/${q}`);
    await expect(kind).toHaveText(/^A quark/);
    await page.waitForLoadState("networkidle"); // buttons only work once the screen's scripts have loaded
    await pageMenu(page, "Hadronize");
    await expect(kind).toHaveText(/^A hadron/, { timeout: 15_000 }); // the screen refreshes after the move; slow in dev
    const { data: kept } = await admin().from("nodes").select("level, parent_id").eq("title", `Sigma x ${s}`).single();
    expect(kept).toEqual({ level: "detail", parent_id: q }); // its neutrino stays a neutrino of the new hadron
    await page.goto(`/node/${q2}`);
    await expect(kind).toHaveText(/^A quark/);
    await page.waitForLoadState("networkidle");

    // A move's description shows only while it is hovered
    await page.getByRole("main").getByRole("button", { name: /^Options for/ }).click();
    const deconfine = page.getByRole("menuitem", { name: "Deconfine" });
    const moves = page.getByRole("menu");
    await expect(deconfine).not.toHaveAttribute("title");
    await expect(moves.getByText(/Leaves its hadron/)).toHaveCount(0);
    await deconfine.hover();
    await expect(moves.getByText(/Leaves its hadron/)).toBeVisible();
    await moves.getByRole("menuitem", { name: "Rename" }).hover();
    await expect(moves.getByText(/Leaves its hadron/)).toHaveCount(0);

    await deconfine.click();
    await expect(kind).toHaveText(/^A lepton/, { timeout: 15_000 });

    await pageMenu(page, "Tunnel to…");
    await page.getByLabel("Field to tunnel to").selectOption({ label: `E2E Elsewhere ${s}` });
    await page.getByRole("button", { name: "Tunnel", exact: true }).click();
    await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText(`E2E Elsewhere ${s}`, { timeout: 15_000 });
    await expect(kind).toHaveText(/^A lepton/);
  } finally {
    await cleanup(page, s);
  }
});

test("field: colour, hide, overview", async ({ page }) => {
  const s = stamp + 8;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Colour ${s}`, "field");
    const other = await makeNode(`E2E Other ${s}`, "field");
    const hadron = await makeNode(`Spin ${s}`, "topic", field);
    const q = await makeNode(`Pauli ${s}`, "concept", hadron);
    const l = await makeNode(`Eigen ${s}`, "concept", other);
    const { data: type } = await admin().from("link_types").select("id").eq("name", "mentions").single();
    await admin().from("links").insert({ source_id: q, target_id: l, type_id: type!.id, status: "approved", origin: "text", owner_id: process.env.ALLOWED_USER_ID });

    await page.goto(`/node/${field}`);
    await expect(page.getByLabel("Overview")).toHaveText("1 hadron, 1 quark, 0 leptons, 0 neutrinos");
    await expect(page.getByRole("region", { name: "Most connected" })).toContainText(`E2E Other ${s}`);
    await expect(page.getByRole("region", { name: "Most connected" })).toContainText("1 interaction");

    await page.waitForLoadState("networkidle"); // the picker only reacts once the screen's scripts have loaded
    // Colour, font and the map live in the sidebar's ⋯ menu, not on the page
    await expect(page.locator("main").getByLabel("Field colour")).toHaveCount(0);
    const menuFor = async (item: string) => {
      await page.getByRole("complementary", { name: "Particles" }).getByRole("link", { name: `E2E Colour ${s}` }).hover();
      await page.getByRole("button", { name: `More for E2E Colour ${s}` }).click();
      await page.getByRole("menuitem", { name: item, exact: true }).click();
    };
    const row = async () => (await admin().from("nodes").select("colour, hidden").eq("id", field).single()).data;
    await menuFor("Colour");
    await page.getByLabel("Field colour").fill("#12ab34");
    await expect(page.getByRole("button", { name: "Use palette colour" })).toBeVisible();
    await page.keyboard.press("Escape"); // closing at once must not lose it
    await expect(page.getByLabel("Field colour")).toHaveCount(0);
    await expect.poll(row).toMatchObject({ colour: "#12ab34" });
    await menuFor("Font");
    await expect(page.getByRole("dialog", { name: "Font" }).getByRole("radio")).toHaveCount(8);
    await page.keyboard.press("Escape");
    await menuFor("Hide from the map");
    await expect.poll(row).toEqual({ colour: "#12ab34", hidden: true });
    await page.reload();
    await page.waitForLoadState("networkidle");
    await page.getByRole("complementary", { name: "Particles" }).getByRole("link", { name: `E2E Colour ${s}` }).hover();
    await page.getByRole("button", { name: `More for E2E Colour ${s}` }).click();
    await expect(page.getByRole("menuitem", { name: "Show on the map" })).toBeVisible();
    await page.getByRole("menuitem", { name: "Colour" }).click();
    await expect(page.getByLabel("Field colour")).toHaveValue("#12ab34");
    await page.keyboard.press("Escape");

    await page.goto("/");
    await expect(page.getByRole("main").getByRole("link", { name: new RegExp(`E2E Colour ${s}`) })).toContainText("Hidden from map");
    await page.goto("/map");
    await expect(page.getByRole("checkbox", { name: new RegExp(`E2E Colour ${s}`) })).not.toBeChecked();
    await expect(page.getByRole("checkbox", { name: new RegExp(`E2E Other ${s}`) })).toBeChecked();
  } finally {
    await cleanup(page, s);
  }
});

test("sidebar: reorder a field's particles", async ({ page }) => {
  const s = stamp + 9;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Order ${s}`, "field");
    for (const t of ["A", "B", "C"]) await makeNode(`${t} hadron ${s}`, "topic", field);
    await page.goto(`/node/${field}`);
    const bar = page.getByRole("complementary", { name: "Particles" });
    const names = () => bar.getByRole("link", { name: new RegExp(`hadron ${s}`) }).allTextContents();
    await expect.poll(names).toEqual([`A hadron ${s}`, `B hadron ${s}`, `C hadron ${s}`]);
    await page.waitForLoadState("networkidle");
    // Drag C onto A's top edge (the ↑/↓ buttons are gone)
    const rowOf = (t: string) => bar.locator("li > div").filter({ has: page.getByRole("link", { name: t, exact: true }) });
    const a = (await rowOf(`A hadron ${s}`).boundingBox())!;
    await rowOf(`C hadron ${s}`).dragTo(rowOf(`A hadron ${s}`), { targetPosition: { x: a.width / 2, y: 2 } });
    await expect.poll(names, { timeout: 15_000 }).toEqual([`C hadron ${s}`, `A hadron ${s}`, `B hadron ${s}`]);
    await expect(bar).toHaveAttribute("aria-busy", "false");
    await page.reload();
    await expect.poll(names).toEqual([`C hadron ${s}`, `A hadron ${s}`, `B hadron ${s}`]);
    const list = page.getByRole("region", { name: "Contents" }).getByRole("link");
    await expect(list.first()).toContainText(`C hadron ${s}`);
    await expect(list.last()).toContainText(`B hadron ${s}`);
  } finally {
    await cleanup(page, s);
  }
});

test("tidy: turn a hand-made interaction into words", async ({ page }) => {
  const s = stamp + 11;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Tidy ${s}`, "field");
    const a = await makeNode(`Pauli ${s}`, "concept", field);
    const b = await makeNode(`Born ${s}`, "concept", field);
    const { data: type } = await admin().from("link_types").select("id").eq("name", "related").single();
    await admin().from("links").insert({ source_id: a, target_id: b, type_id: type!.id, status: "approved", origin: "manual", owner_id: process.env.ALLOWED_USER_ID });

    await page.goto("/");
    await page.getByRole("note").getByRole("link", { name: "Tidy up" }).click();
    await page.waitForLoadState("networkidle");
    await page.getByRole("button", { name: `Turn Pauli ${s} → Born ${s} into words` }).click();
    await expect(page.getByRole("button", { name: `Turn Pauli ${s} → Born ${s} into words` })).toHaveCount(0);

    await page.goto(`/node/${a}`);
    await expect(page.locator(".gauge-link", { hasText: `Born ${s}` })).toBeVisible();
    await expect(page.getByRole("region", { name: "Interactions" })).toContainText(`Born ${s}`);
  } finally {
    await cleanup(page, s);
  }
});

test("neutrinos live in the text", async ({ page }) => {
  const s = stamp + 12;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Nu ${s}`, "field");
    const hadron = await makeNode(`Matrices ${s}`, "topic", field);
    const q = await makeNode(`Characteristic polynomial ${s}`, "concept", hadron);
    const gone = await makeNode(`Gone ${s}`, "concept", hadron);
    await page.goto(`/node/${q}`);
    await page.waitForLoadState("networkidle");
    const editor = page.locator(".bn-editor").first();
    await editor.click();
    await page.keyboard.type("Expand the ");
    await page.keyboard.type("/neutrino");
    await page.keyboard.press("Enter");
    const nameBox = page.getByLabel("New neutrino name");
    await nameBox.fill(`2x2 determinant ${s}`);
    await nameBox.press("Enter");
    const words = page.locator(".bn-editor .gauge-neutrino", { hasText: `2x2 determinant ${s}` });
    await expect(words).toBeVisible();
    await waitSaved(page);

    // Click → side peek with its own note
    await words.click();
    const peek = page.getByRole("dialog", { name: `2x2 determinant ${s}` });
    await expect(peek).toBeVisible();
    await expect(page).toHaveURL(/\?peek=/);
    await peek.locator(".bn-editor").click({ timeout: 15_000 }); // its note loads after the panel opens (slow in dev)
    await page.keyboard.type("ad minus bc");
    await expect(peek.getByText("Saved")).toBeVisible({ timeout: 15_000 });
    await page.keyboard.press("Escape");
    await expect(peek).toHaveCount(0);
    await words.click();
    await expect(page.getByRole("dialog", { name: `2x2 determinant ${s}` })).toContainText("ad minus bc", { timeout: 15_000 });

    // A neutrino has no screen of its own
    const { data: nu } = await admin().from("nodes").select("id").eq("title", `2x2 determinant ${s}`).single();
    await page.goto(`/node/${nu!.id}`);
    await expect(page).toHaveURL(new RegExp(`/node/${q}\\?peek=${nu!.id}`));
    await expect(page.getByRole("dialog", { name: `2x2 determinant ${s}` })).toBeVisible({ timeout: 15_000 }); // named once its data loads

    // Words deleted → the neutrino comes back as a line at the end
    await page.goto(`/node/${q}`);
    await page.waitForLoadState("networkidle");
    await page.locator(".bn-editor").first().click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Backspace");
    await waitSaved(page);
    await page.reload();
    await expect(page.locator(".bn-editor .gauge-neutrino", { hasText: `2x2 determinant ${s}` })).toBeVisible();

    // A highlight to a deleted particle is struck through
    const { data: other } = await admin().from("nodes").select("id").eq("id", gone).single();
    expect(other).toBeTruthy();
    const words2 = { type: "nodeLink", props: { targetId: gone, targetBlockId: "", label: "x" }, content: [{ type: "text", text: "old idea", styles: {} }] };
    const holder = await makeNode(`Holder ${s}`, "concept", hadron, [{ type: "paragraph", props: {}, content: [words2], children: [] }]);
    await admin().from("nodes").delete().eq("id", gone);
    await page.goto(`/node/${holder}`);
    await expect(page.locator(".bn-editor .line-through", { hasText: "old idea" })).toBeVisible();
  } finally {
    await cleanup(page, s);
  }
});

test("a hadron holds its quarks as blocks", async ({ page }) => {
  const s = stamp + 20;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Blocks ${s}`, "field");
    const hadron = await makeNode(`Vectors ${s}`, "topic", field);
    const a = await makeNode(`Span ${s}`, "concept", hadron);
    await makeNode(`Basis ${s}`, "concept", hadron);
    const block = (title: string) => page.locator(".bn-editor [data-content-type='particlePage']", { hasText: title });

    await page.goto(`/node/${hadron}`);
    await page.waitForLoadState("networkidle");
    await expect(block(`Span ${s}`)).toBeVisible();
    await expect(block(`Basis ${s}`)).toBeVisible();
    await waitSaved(page); // the blocks added on open are saved
    // Adding them leaves nothing selected (no toolbar), and they read as the app's own text, not browser links.
    await expect(page.locator(".bn-formatting-toolbar")).toHaveCount(0);
    const ink = await page.locator(".bn-editor").first().evaluate((e) => getComputedStyle(e).color);
    await expect(block(`Span ${s}`).locator("a")).toHaveCSS("color", ink);
    await expect(block(`Span ${s}`).locator("a")).toHaveCSS("text-decoration-line", "none");
    // A grey chip sized to its content, with no particle dot that reads as a bullet
    await expect(block(`Span ${s}`).locator("svg[data-kind]")).toHaveCount(0);
    expect(await block(`Span ${s}`).locator("a").evaluate((e) => getComputedStyle(e).backgroundColor)).not.toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
    const chipWidth = (await block(`Span ${s}`).locator("a").boundingBox())!.width;
    const editorWidth = (await page.locator(".bn-editor").first().boundingBox())!.width;
    expect(chipWidth).toBeLessThan(editorWidth / 2);

    // /quark makes a new quark right where it was typed
    await page.locator(".bn-editor").first().click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.press("Enter");
    await page.keyboard.type("/quark");
    await page.keyboard.press("Enter");
    const nameBox = page.getByLabel("New quark name");
    await nameBox.fill(`Dimension ${s}`);
    await nameBox.press("Enter");
    await expect(block(`Dimension ${s}`)).toBeVisible();
    const { data: c } = await admin().from("nodes").select("level, parent_id").eq("title", `Dimension ${s}`).single();
    expect(c).toEqual({ level: "concept", parent_id: hadron });
    await expect(page.getByRole("complementary", { name: "Particles" }).getByText(`Dimension ${s}`)).toBeVisible({ timeout: 15_000 });
    await waitSaved(page);

    // A deleted block comes back at the end
    await block(`Basis ${s}`).hover();
    await page.locator(".bn-side-menu [draggable='true']").click(); // the block's handle opens its menu
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await expect(block(`Basis ${s}`)).toHaveCount(0);
    await waitSaved(page);
    await page.reload();
    await expect(page.locator(".bn-editor [data-content-type='particlePage']").last()).toContainText(`Basis ${s}`);
    await waitSaved(page);

    // Clicking a block opens the quark
    await block(`Span ${s}`).getByRole("link").click();
    await expect(page).toHaveURL(new RegExp(`/node/${a}$`), { timeout: 15_000 });

    // A quark that leaves the hadron leaves its text too
    await page.waitForLoadState("networkidle");
    await pageMenu(page, "Deconfine");
    await expect(page.locator("main").getByText(/^A lepton/)).toBeVisible({ timeout: 15_000 });
    await page.goto(`/node/${hadron}`);
    await expect(block(`Basis ${s}`)).toBeVisible();
    await expect(block(`Span ${s}`)).toHaveCount(0);
  } finally {
    await cleanup(page, s);
  }
});

test("a hadron can hold neutrinos of its own", async ({ page }) => {
  const s = stamp + 30;
  await signIn(page);
  try {
    const field = await makeNode(`E2E HadNu ${s}`, "field");
    const hadron = await makeNode(`Groups ${s}`, "topic", field);
    await page.goto(`/node/${hadron}`);
    await page.waitForLoadState("networkidle");
    await page.locator(".bn-editor").first().click();
    await page.keyboard.type("Every group has an ");
    await page.keyboard.type("/neutrino");
    await page.keyboard.press("Enter");
    const nameBox = page.getByLabel("New neutrino name");
    await nameBox.fill(`identity ${s}`);
    await nameBox.press("Enter");
    await expect(page.locator(".bn-editor .gauge-neutrino", { hasText: `identity ${s}` })).toBeVisible({ timeout: 15_000 });
    await waitSaved(page);
    const { data: nu } = await admin().from("nodes").select("id, level, parent_id").eq("title", `identity ${s}`).single();
    expect(nu).toMatchObject({ level: "detail", parent_id: hadron });

    // Opening the neutrino directly lands on the hadron with its peek open.
    await page.goto(`/node/${nu!.id}`);
    await expect(page).toHaveURL(new RegExp(`/node/${hadron}\\?peek=${nu!.id}`), { timeout: 15_000 });
    await expect(page.getByRole("dialog", { name: `identity ${s}` })).toBeVisible({ timeout: 15_000 });
  } finally {
    await cleanup(page, s);
  }
});

test("dark theme: a particle page has no light surfaces", async ({ page }) => {
  const s = stamp + 20;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Dark ${s}`, "field");
    const hadron = await makeNode(`Groups ${s}`, "topic", field);
    const other = await makeNode(`Cosets ${s}`, "concept", hadron);
    const q = await makeNode(`Lagrange ${s}`, "concept", hadron);
    const nu = await makeNode(`Index ${s}`, "detail", q);
    const nl = (targetId: string, text: string) => ({ type: "nodeLink", props: { targetId, targetBlockId: "", label: text }, content: [{ type: "text", text, styles: {} }] });
    await admin().from("notes").insert({
      node_id: q,
      owner_id: (await admin().from("nodes").select("owner_id").eq("id", q).single()).data!.owner_id,
      plain_text: "",
      content: [
        { type: "paragraph", props: {}, content: [{ type: "text", text: "Order divides by ", styles: {} }, nl(other, "cosets"), { type: "text", text: " and the ", styles: {} }, nl(nu, "index"), { type: "text", text: " plain words here", styles: {} }], children: [] },
        { type: "paragraph", props: {}, content: [{ type: "math", props: { tex: "|G| = [G:H]|H|" } }], children: [] },
      ],
    });
    await setTheme(page, "dark");
    await page.goto(`/node/${q}`);
    await page.waitForLoadState("networkidle");
    const editor = page.locator(".bn-editor").first();
    expect(await groundLuminance(page.locator("main"))).toBeLessThan(0.3);
    expect(await groundLuminance(editor)).toBeLessThan(0.3);
    expect(await inkLuminance(editor)).toBeGreaterThan(0.6);
    expect(await inkLuminance(page.locator(".bn-editor .gauge-link"))).toBeGreaterThan(0.45);

    // Selection toolbar and the Interact picker
    await page.getByText("plain words here").dblclick();
    const toolbar = page.locator(".bn-formatting-toolbar");
    await expect(toolbar).toBeVisible();
    expect(await groundLuminance(toolbar)).toBeLessThan(0.3);
    await page.getByRole("button", { name: /Interact/ }).click();
    const picker = page.getByRole("dialog", { name: /Interact/ });
    await expect(picker).toBeVisible();
    expect(await groundLuminance(picker)).toBeLessThan(0.3);
    await page.keyboard.press("Escape");

    // Neutrino peek
    await page.locator(".bn-editor .gauge-neutrino").click();
    const peek = page.getByRole("dialog", { name: `Index ${s}` });
    await expect(peek).toBeVisible();
    expect(await groundLuminance(peek)).toBeLessThan(0.3);
    if (process.env.SHOTS) await page.screenshot({ path: "docs/superpowers/screenshots/round5-dark.png" });

    // The storage meter's fill is drawn (it is a coloured bar on the chip)
    await page.goto("/settings");
    const fills = page.locator("main .h-2.rounded > .h-2");
    if (await fills.count()) expect(await fills.first().evaluate((e) => getComputedStyle(e).backgroundColor)).not.toMatch(/rgba\(0, 0, 0, 0\)/);

    // Light theme still works
    await setTheme(page, "light");
    await page.goto(`/node/${q}`);
    await page.waitForLoadState("networkidle");
    expect(await groundLuminance(page.locator(".bn-editor").first())).toBeGreaterThan(0.8);
    expect(await inkLuminance(page.locator(".bn-editor").first())).toBeLessThan(0.3);
  } finally {
    await cleanup(page, s);
  }
});

test("a field shows everything in it in an outline", async ({ page }) => {
  const s = stamp + 40;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Outline ${s}`, "field");
    const h = await makeNode(`Ohadron ${s}`, "topic", field);
    const q = await makeNode(`Oquark ${s}`, "concept", h);
    await makeNode(`Oneutrino ${s}`, "detail", q);
    await page.goto(`/node/${field}`);
    // Shown straight away: no heading, no toggle, and the old Hadrons and Leptons lists are gone.
    const section = page.getByRole("region", { name: "Contents" });
    const link = (t: string) => section.getByRole("link", { name: t, exact: true });
    await expect(link(`Oquark ${s}`)).toBeVisible();
    await expect(link(`Oneutrino ${s}`)).toBeVisible();
    await expect(section.getByRole("button", { name: /Everything in this field/ })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Hadrons" })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Leptons" })).toHaveCount(0);
    await expect(page.getByText(/Everything in this field/)).toHaveCount(0);
    const left = async (t: string) => (await link(t).locator("svg").boundingBox())!.x;
    expect(await left(`Oquark ${s}`)).toBeGreaterThan(await left(`Ohadron ${s}`));
    expect(await left(`Oneutrino ${s}`)).toBeGreaterThan(await left(`Oquark ${s}`));
    // No box around it, and a touch bigger than small text.
    const box = section.locator("> div").first();
    expect(await box.evaluate((e) => getComputedStyle(e).borderTopWidth)).toBe("0px");
    expect(parseFloat(await link(`Oquark ${s}`).evaluate((e) => getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(16);

    await page.waitForLoadState("networkidle");
    await link(`Oquark ${s}`).click();
    await expect(page).toHaveURL(new RegExp(`/node/${q}$`), { timeout: 15_000 });
  } finally {
    await cleanup(page, s);
  }
});

test("settings: wide pages, remembered", async ({ page }) => {
  const s = stamp + 41;
  await page.setViewportSize({ width: 1600, height: 900 });
  await signIn(page);
  try {
    const field = await makeNode(`E2E Wide ${s}`, "field");
    const width = async () => (await page.locator("main").first().boundingBox())!.width;
    await page.goto(`/node/${field}`);
    await expect(page.getByRole("textbox", { name: "Description" })).toBeVisible();
    expect(await width()).toBeLessThan(800);

    await page.goto("/settings");
    const wide = page.getByRole("checkbox", { name: "Wide pages" });
    await expect(wide).not.toBeChecked();
    await page.waitForLoadState("networkidle");
    await wide.check();
    await page.goto(`/node/${field}`);
    await expect(page.getByRole("textbox", { name: "Description" })).toBeVisible();
    expect(await width()).toBeGreaterThan(1100);

    await page.goto("/settings");
    await expect(page.getByRole("checkbox", { name: "Wide pages" })).toBeChecked();
    await page.getByRole("checkbox", { name: "Wide pages" }).uncheck();
  } finally {
    await cleanup(page, s);
  }
});
