import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./helpers";

/** The sign-in cookie holds the session as JSON (maybe split into .0/.1 parts, maybe "base64-" encoded). Age it as if an hour had passed. */
async function ageSession(page: Page) {
  const ctx = page.context();
  const all = (await ctx.cookies()).filter((c) => /^sb-.*-auth-token(\.\d+)?$/.test(c.name)).sort((a, b) => a.name.localeCompare(b.name));
  expect(all.length).toBeGreaterThan(0);
  const raw = all.map((c) => c.value).join("");
  const b64 = raw.startsWith("base64-");
  const json = JSON.parse(b64 ? Buffer.from(raw.slice(7), "base64url").toString() : decodeURIComponent(raw));
  const old = Math.floor(Date.now() / 1000) - 60;
  // Forge nothing: keep the real tokens, only mark the access token as expired so the app must renew it.
  json.expires_at = old;
  const value = b64 ? "base64-" + Buffer.from(JSON.stringify(json)).toString("base64url") : encodeURIComponent(JSON.stringify(json));
  await ctx.clearCookies({ name: /^sb-.*-auth-token/ });
  // A browser refuses cookies over 4 KB, so a long session is split into parts as Supabase does.
  const name = all[0].name.replace(/\.\d+$/, "");
  const parts = value.match(/.{1,3000}/g)!;
  await ctx.addCookies(parts.map((v, i) => ({ ...all[0], name: parts.length > 1 ? `${name}.${i}` : name, value: v })));
}

test("coming back after the sign-in has aged keeps you signed in", async ({ page }) => {
  await signIn(page);
  await ageSession(page);
  await page.goto("/");
  await expect(page).not.toHaveURL(/\/login/);
  // And again: the renewed sign-in was saved, not just used once.
  await page.goto("/settings");
  await expect(page).not.toHaveURL(/\/login/);
  await page.context().clearCookies({ name: /never/ });
  const fresh = await page.context().newPage();
  await fresh.goto("/map");
  await expect(fresh).not.toHaveURL(/\/login/);
});

test("the sign-in is saved to last, not thrown away when the browser closes", async ({ page }) => {
  await signIn(page);
  const auth = (await page.context().cookies()).filter((c) => /^sb-.*-auth-token/.test(c.name));
  expect(auth.length).toBeGreaterThan(0);
  for (const c of auth) expect(c.expires, `${c.name} expires`).toBeGreaterThan(Date.now() / 1000 + 30 * 24 * 3600);
});

test("many requests renewing an aged sign-in at once don't sign you out", async ({ page }) => {
  await signIn(page);
  await ageSession(page);
  // Same old cookie on all of them, like a page and its prefetches after a long break.
  const codes = await page.evaluate(() => Promise.all(["/", "/map", "/settings", "/review", "/tidy", "/", "/map", "/settings"].map((u) => fetch(u, { redirect: "manual" }).then((r) => r.status))));
  expect(codes.every((c) => c === 200)).toBe(true);
  // Later visits, past the 10-second grace for reusing a renewal, still work.
  await page.waitForTimeout(12_000);
  await page.goto("/settings");
  await expect(page).not.toHaveURL(/\/login/);
  await page.waitForTimeout(2_000);
  await page.goto("/");
  await expect(page).not.toHaveURL(/\/login/);
});
