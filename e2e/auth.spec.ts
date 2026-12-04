import { expect, test } from "@playwright/test";
import { admin } from "./helpers";

// Follows the email link the way a browser does, through Supabase's verify step, so the app gets
// whatever form of link Supabase actually sends (tokens after "#", ?code= or ?token_hash=).
async function emailLink(base: string) {
  const sb = admin();
  const { data: user } = await sb.auth.admin.getUserById(process.env.ALLOWED_USER_ID!);
  const { data, error } = await sb.auth.admin.generateLink({
    type: "magiclink",
    email: user.user!.email!,
    options: { redirectTo: `${base}/auth/callback` },
  });
  if (error) throw error;
  return data.properties.action_link;
}

test("the emailed sign-in link signs you in", async ({ page, baseURL }) => {
  await page.goto(await emailLink(baseURL!));
  await expect(page).toHaveURL(new URL("/", baseURL).href);
  await expect(page.getByRole("heading", { name: "Your universe" })).toBeVisible();
});

test("a link that no longer works says so", async ({ page }) => {
  await page.goto("/auth/callback?token_hash=nope&type=magiclink");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText(/link didn.t work/i)).toBeVisible();
});
