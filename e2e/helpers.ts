import { expect, type Locator, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

export const admin = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } },
  );

const owner = () => process.env.ALLOWED_USER_ID!;

export async function signIn(page: Page) {
  const { data: user } = await admin().auth.admin.getUserById(owner());
  const { data, error } = await admin().auth.admin.generateLink({
    type: "magiclink",
    email: user.user!.email!,
  });
  if (error) throw error;
  await page.goto(
    `/auth/callback?token_hash=${data.properties.hashed_token}&type=magiclink`,
  );
  await expect(page).toHaveURL(/\/$/);
}

/** Open a particle's interactions pop-up (if it isn't open) and return it. */
export async function interactions(page: Page) {
  const list = page.getByRole("dialog", { name: "Interactions" });
  if (!(await list.isVisible())) await page.locator("main").getByRole("button", { name: /^\d+ interactions?$/ }).click();
  return list;
}

/** Create a node (and optionally its page content) directly in the DB, owned by the app's owner. */
export async function makeNode(
  title: string,
  level: string,
  parentId: string | null = null,
  content?: unknown[],
) {
  const sb = admin();
  const { data, error } = await sb
    .from("nodes")
    .insert({ title, level, parent_id: parentId, owner_id: owner() })
    .select("id")
    .single();
  if (error) throw error;
  if (content) {
    const r = await sb
      .from("notes")
      .insert({ node_id: data.id, content, plain_text: "", owner_id: owner() });
    if (r.error) throw r.error;
  }
  return data.id as string;
}

/** Remove everything whose title contains `stamp`: stored files first (through the app), then each stamped row with everything under it, leaves first. */
export async function cleanup(page: Page, stamp: number) {
  const sb = admin();
  const { data: stamped } = await sb.from("nodes").select("id, parent_id").like("title", `%${stamp}%`);
  // Children made during a test (a neutrino named from words, say) may not carry the stamp, and a parent
  // can't be deleted while it has children: take each stamped row's whole family, then delete leaves first.
  const parentOf = new Map<string, string | null>();
  let next = (stamped ?? []).map((n) => n.id);
  for (const n of stamped ?? []) parentOf.set(n.id, n.parent_id);
  while (next.length) {
    const { data: kids } = await sb.from("nodes").select("id, parent_id").in("parent_id", next);
    next = (kids ?? []).filter((k) => !parentOf.has(k.id)).map((k) => k.id);
    for (const k of kids ?? []) parentOf.set(k.id, k.parent_id);
  }
  const ids = [...parentOf.keys()];
  if (ids.length) {
    const { data: notes } = await sb.from("notes").select("id").in("node_id", ids);
    const { data: files } = await sb
      .from("files")
      .select("id")
      .in(
        "note_id",
        (notes ?? []).map((n) => n.id),
      );
    for (const f of files ?? []) await page.request.delete(`/api/files/${f.id}`);
  }
  const left = new Set(ids);
  while (left.size) {
    const parents = new Set([...left].map((id) => parentOf.get(id)).filter((p): p is string => !!p && left.has(p)));
    const leaves = [...left].filter((id) => !parents.has(id));
    const { error } = await sb.from("nodes").delete().in("id", leaves);
    if (error) throw new Error(`cleanup ${stamp}: ${error.message}`);
    leaves.forEach((id) => left.delete(id));
  }
}

export async function waitSaved(page: Page) {
  await expect(page.getByText("Unsaved changes")).toBeHidden({
    timeout: 10_000,
  });
  await expect(page.getByText("Saving…")).toBeHidden({ timeout: 10_000 });
  await expect(page.getByText("Saved", { exact: true })).toBeVisible({
    timeout: 10_000,
  });
}

/** Luminance (0 dark … 1 light) of what an element is drawn on: its own background, else the nearest ancestor's. */
export async function groundLuminance(el: Locator): Promise<number> {
  return el.evaluate((node) => {
    let cur: Element | null = node;
    while (cur) {
      const m = getComputedStyle(cur).backgroundColor.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0];
      if ((m[3] ?? 1) > 0.5) return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255;
      cur = cur.parentElement;
    }
    return 1; // the canvas is white
  });
}

/** Luminance of an element's text colour. */
export async function inkLuminance(el: Locator): Promise<number> {
  return el.evaluate((node) => {
    const m = getComputedStyle(node).color.match(/[\d.]+/g)!.map(Number);
    return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255;
  });
}

export async function setTheme(page: Page, theme: "dark" | "light") {
  await page.context().addCookies([{ name: "gauge-theme", value: theme, url: page.url().startsWith("http") ? new URL(page.url()).origin : "http://localhost:3000" }]);
}
