import { expect, type Page } from "@playwright/test";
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

/** Remove everything whose title contains `stamp`: stored files first (through the app), then nodes deepest-first. */
export async function cleanup(page: Page, stamp: number) {
  const sb = admin();
  const { data: nodes } = await sb
    .from("nodes")
    .select("id")
    .like("title", `%${stamp}%`);
  const ids = (nodes ?? []).map((n) => n.id);
  if (ids.length) {
    const { data: notes } = await sb
      .from("notes")
      .select("id")
      .in("node_id", ids);
    const { data: files } = await sb
      .from("files")
      .select("id")
      .in(
        "note_id",
        (notes ?? []).map((n) => n.id),
      );
    for (const f of files ?? [])
      await page.request.delete(`/api/files/${f.id}`);
  }
  for (const level of ["detail", "concept", "topic", "field"]) {
    await sb
      .from("nodes")
      .delete()
      .like("title", `%${stamp}%`)
      .eq("level", level);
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
