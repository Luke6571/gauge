import type { SupabaseClient, User } from "@supabase/supabase-js";
import { deleteKey } from "@/lib/ai/keys";
import { isMember } from "@/lib/members";

// Who may use Gauge. Everything here takes the service-role client, after requireAdmin().

export type Person = { id: string; email: string; isAdmin: boolean; joined: boolean };

const PER_PAGE = 1000;

async function allAccounts(sb: SupabaseClient): Promise<User[]> {
  const all: User[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: PER_PAGE });
    if (error) throw error;
    all.push(...data.users);
    if (data.users.length < PER_PAGE) return all;
  }
}

/** The admin, then everyone invited (by email). */
export async function listPeople(sb: SupabaseClient, adminId: string): Promise<Person[]> {
  return (await allAccounts(sb))
    .filter((u) => isMember(u, adminId))
    .map((u) => ({ id: u.id, email: u.email ?? "", isAdmin: u.id === adminId, joined: !!u.last_sign_in_at }))
    .sort((a, b) => Number(b.isAdmin) - Number(a.isAdmin) || a.email.localeCompare(b.email));
}

/** Makes an account for this email, which signing in with Google then joins; or lets someone removed back in. Gives a new account's id. */
export async function invite(sb: SupabaseClient, email: string): Promise<string | null> {
  const address = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) throw new Error("That doesn't look like an email address.");
  const existing = (await allAccounts(sb)).find((u) => u.email?.toLowerCase() === address);
  if (existing) {
    const { error } = await sb.auth.admin.updateUserById(existing.id, { app_metadata: { gauge_member: true }, ban_duration: "none" });
    if (error) throw error;
    return null;
  }
  const { data, error } = await sb.auth.admin.createUser({ email: address, email_confirm: true, app_metadata: { gauge_member: true } });
  if (error) throw error;
  return data.user.id;
}

/** Shuts someone out. Their account and notes are kept, so inviting them again brings everything back. */
export async function remove(sb: SupabaseClient, id: string, adminId: string): Promise<void> {
  if (id === adminId) throw new Error("You can't remove yourself.");
  await deleteKey(sb, id);
  const { error } = await sb.auth.admin.updateUserById(id, { app_metadata: { gauge_member: false }, ban_duration: "876000h" });
  if (error) throw error;
}
