"use server";

import { revalidatePath } from "next/cache";
import { createKey, deleteKey } from "@/lib/ai/keys";
import { requireAdmin, requireMember } from "@/lib/auth";
import * as people from "@/lib/people";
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
    await people.invite(createAdminSupabase(), email);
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
