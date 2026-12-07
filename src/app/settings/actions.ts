"use server";

import { revalidatePath } from "next/cache";
import { createKey, deleteKey } from "@/lib/ai/keys";
import { ownedClient } from "@/lib/ai/owned";
import { requireAdmin, requireMember } from "@/lib/auth";
import * as people from "@/lib/people";
import { loadSamples } from "@/lib/samples";
import { STARTER } from "@/lib/starter";
import { createAdminSupabase } from "@/lib/supabase/admin";

type Result<T = void> = { ok: true; data: T } | { ok: false; error: string };

async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    const data = await fn();
    revalidatePath("/settings");
    return { ok: true, data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong" };
  }
}

export async function inviteAction(email: string) {
  return run(async () => {
    await requireAdmin();
    const sb = createAdminSupabase();
    const newId = await people.invite(sb, email);
    // Someone new finds a starter notebook waiting. If that fails they are still invited, and can load it themselves.
    if (newId) await loadSamples(ownedClient(sb, newId), STARTER).catch((e) => console.error("starter notebook failed", e));
  });
}

export async function removeAction(id: string) {
  return run(async () => {
    const { user } = await requireAdmin();
    await people.remove(createAdminSupabase(), id, user.id);
  });
}

/** The new key, shown to its owner once. */
export async function makeKeyAction() {
  return run(async () => createKey(createAdminSupabase(), (await requireMember()).user.id));
}

export async function deleteKeyAction() {
  return run(async () => deleteKey(createAdminSupabase(), (await requireMember()).user.id));
}

/** Kept on the person's account and carried in their sign-in token, which is renewed so it counts at once. */
export async function setDecayAction(on: boolean) {
  const res = await run(async () => {
    const { supabase } = await requireMember();
    const saved = await supabase.auth.updateUser({ data: { decay: on === true } });
    if (saved.error) throw saved.error;
    const renewed = await supabase.auth.refreshSession();
    if (renewed.error) throw renewed.error;
  });
  if (res.ok) revalidatePath("/", "layout");
  return res;
}
