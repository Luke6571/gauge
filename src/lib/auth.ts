import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createServerSupabase } from "@/lib/supabase/server";
import { serverEnv } from "@/lib/env";

export class UnauthorizedError extends Error {
  readonly status = 401;
  constructor(message = "Not signed in as the owner") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export function isOwner(userId: string | undefined, allowedId: string): boolean {
  return !!userId && userId === allowedId;
}

/** Every privileged server action/route calls this first. */
export async function requireOwner(): Promise<{ user: User; supabase: SupabaseClient }> {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getUser();
  if (!data.user || !isOwner(data.user.id, serverEnv().ALLOWED_USER_ID)) {
    throw new UnauthorizedError();
  }
  return { user: data.user, supabase: supabase as unknown as SupabaseClient };
}
