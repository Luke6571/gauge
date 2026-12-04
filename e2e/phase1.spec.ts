import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import path from "node:path";

/**
 * Runs against the real cloud Supabase/R2/B2 project (env from .env.local / .env).
 * Signs in as the owner by generating a magic link with the service-role key.
 */
const admin = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
  });

async function signIn(page: Page) {
  const { data: user } = await admin().auth.admin.getUserById(process.env.ALLOWED_USER_ID!);
  const { data, error } = await admin().auth.admin.generateLink({ type: "magiclink", email: user.user!.email! });
  if (error) throw error;
  await page.goto(`/auth/callback?token_hash=${data.properties.hashed_token}&type=magiclink`);
  await expect(page).toHaveURL(/\/$/);
}

async function r2Usage(page: Page): Promise<string> {
  await page.goto("/settings");
  return (await page.getByTestId("usage-Cloudflare R2").textContent()) ?? "";
}

const stamp = Date.now();
const FIELD = `E2E Physics ${stamp}`;

test.afterAll(async () => {
  // Delete deepest first: concept → topic → field (hierarchy forbids deleting parents with children).
  const sb = admin();
  for (const level of ["detail", "concept", "topic", "field"]) {
    await sb.from("nodes").delete().like("title", `%${stamp}%`).eq("level", level);
  }
});

test("build a hierarchy, write LaTeX, upload and view a PDF", async ({ page }) => {
  await signIn(page);
  const before = await r2Usage(page);

  await page.goto("/");
  await page.getByLabel("New field").fill(FIELD);
  await page.getByRole("button", { name: "Add field" }).click();
  await page.getByRole("link", { name: FIELD }).click();

  await page.getByLabel("New topic").fill(`Quantum Mechanics ${stamp}`);
  await page.getByRole("button", { name: "Add topic" }).click();
  await page.getByRole("link", { name: `Quantum Mechanics ${stamp}` }).click();

  await page.getByLabel("New concept").fill(`Quantum Tunneling ${stamp}`);
  await page.getByRole("button", { name: "Add concept" }).click();
  await page.getByRole("link", { name: `Quantum Tunneling ${stamp}` }).click();
  await expect(page.getByText("concept", { exact: true })).toBeVisible();

  // Note with an equation
  await page.getByRole("button", { name: "+ New note" }).click();
  const editor = page.locator(".bn-editor").first();
  await editor.click();
  await page.keyboard.type("/equation");
  await page.keyboard.press("Enter");
  await page.locator("textarea").fill("E = mc^2");
  await page.locator("textarea").blur();
  await expect(page.locator(".katex").first()).toBeVisible();
  await expect(page.getByText("Unsaved changes")).toBeHidden({ timeout: 10_000 });
  await expect(page.getByText("Saved", { exact: true })).toBeVisible({ timeout: 10_000 });

  await page.reload();
  await expect(page.locator(".katex").first()).toBeVisible();

  // PDF upload → viewer
  await page.getByTestId("file-input").setInputFiles(path.join(__dirname, "fixtures/sample.pdf"));
  await expect(page.getByRole("link", { name: "sample.pdf" })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".react-pdf__Page canvas").first()).toBeVisible({ timeout: 30_000 });

  expect(await r2Usage(page)).not.toBe(before);

  // Delete file → usage back to where it was
  await page.goBack();
  page.on("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete file" }).click();
  await expect(page.getByRole("link", { name: "sample.pdf" })).toHaveCount(0);
  expect(await r2Usage(page)).toBe(before);
});
