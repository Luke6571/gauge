import type { SupabaseClient } from "@supabase/supabase-js";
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

/**
 * Every privileged server action/route calls this first. The sign-in token is checked here against the
 * project's public signing key (getClaims), not by asking Supabase's sign-in service each time (getUser,
 * about half a second a call). A token stays good until it expires (about an hour), even after signing out elsewhere.
 */
export async function requireOwner(): Promise<{ user: { id: string }; supabase: SupabaseClient }> {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id || !isOwner(id, serverEnv().ALLOWED_USER_ID)) {
    throw new UnauthorizedError();
  }
  return { user: { id }, supabase: supabase as unknown as SupabaseClient };
}
