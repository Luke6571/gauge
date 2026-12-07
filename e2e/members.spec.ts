import { expect, test, type APIRequestContext } from "@playwright/test";
import { createKey } from "../src/lib/ai/keys";
import { invite, remove } from "../src/lib/people";
import { admin } from "./helpers";

// Two throwaway people on the live project; both, and everything they own, are deleted afterwards.
const stamp = Date.now();
const people = { a: `e2e-a-${stamp}@example.com`, b: `e2e-b-${stamp}@example.com` };
const ids: Record<string, string> = {};
let secret = "";

const listPages = (request: APIRequestContext, key: string) =>
  request.post("/api/mcp", {
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json, text/event-stream", "Content-Type": "application/json" },
    data: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "list_pages", arguments: {} } },
  });

test.beforeAll(async () => {
  const sb = admin();
  for (const [who, email] of Object.entries(people)) {
    await invite(sb, email);
    const { data, error } = await sb.auth.admin.generateLink({ type: "magiclink", email });
    if (error) throw error;
    ids[who] = data.user.id;
  }
  const add = async (owner: string, title: string) => {
    const { data, error } = await sb.from("nodes").insert({ owner_id: owner, title, level: "field" }).select("id").single();
    if (error) throw error;
    return data.id as string;
  };
  secret = await add(ids.a, `Secret ${stamp}`);
  await add(ids.b, `Mine ${stamp}`);
});

test.afterAll(async () => {
  const sb = admin();
  for (const id of Object.values(ids)) {
    await sb.from("mcp_tokens").delete().eq("user_id", id);
    await sb.from("nodes").delete().eq("owner_id", id);
    await sb.auth.admin.deleteUser(id);
  }
});

test("an invited person sees only their own Gauge, and their Claude key stops when they are removed", async ({ page, request }) => {
  const sb = admin();
  const { data, error } = await sb.auth.admin.generateLink({ type: "magiclink", email: people.b });
  if (error) throw error;
  await page.goto(`/auth/callback?token_hash=${data.properties.hashed_token}&type=magiclink`);
  await expect(page.getByText(`Mine ${stamp}`).first()).toBeVisible();
  await expect(page.getByText(`Secret ${stamp}`)).toHaveCount(0);

  await page.goto(`/node/${secret}`);
  await page.waitForLoadState("networkidle");
  await expect(page.getByText(`Secret ${stamp}`)).toHaveCount(0);

  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Claude" })).toBeVisible();
  await expect(page.getByTestId("usage-Total")).toBeVisible();
  await expect(page.getByRole("heading", { name: "People" })).toHaveCount(0);

  const key = await createKey(sb, ids.b);
  const listed = await (await listPages(request, key)).text();
  expect(listed).toContain(`Mine ${stamp}`);
  expect(listed).not.toContain(`Secret ${stamp}`);

  await remove(sb, ids.b, process.env.ALLOWED_USER_ID!);
  expect((await listPages(request, key)).status()).toBe(401);

  await page.goto("/settings");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);
});
