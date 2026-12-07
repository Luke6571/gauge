import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerSupabase } from "@/lib/supabase/server";
import { serverEnv } from "@/lib/env";
import { accountFrom, isMember } from "@/lib/members";

export class UnauthorizedError extends Error {
  readonly status = 401;
  constructor(message = "Not signed in") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

/**
 * Every privileged server action/route calls this first. The sign-in token is checked here against the
 * project's public signing key (getClaims), not by asking Supabase's sign-in service each time (getUser,
 * about half a second a call). A token stays good until it expires (about an hour), even after signing out elsewhere.
 */
// `decay`: whether this person turned on decaying particles in Settings. It travels in the token, so reading it costs nothing.
export async function requireMember(): Promise<{ user: { id: string }; supabase: SupabaseClient; isAdmin: boolean; decay: boolean }> {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getClaims();
  const account = accountFrom(data?.claims);
  const adminId = serverEnv().ALLOWED_USER_ID;
  if (!account?.id || !isMember(account, adminId)) throw new UnauthorizedError();
  return { user: { id: account.id }, supabase: supabase as unknown as SupabaseClient, isAdmin: account.id === adminId, decay: data?.claims?.user_metadata?.decay === true };
}

/** For what only the admin may do: inviting and removing people. */
export async function requireAdmin() {
  const member = await requireMember();
  if (!member.isAdmin) throw new UnauthorizedError("Only the admin can do that");
  return member;
}
