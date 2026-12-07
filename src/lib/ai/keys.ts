import { createHash, randomBytes } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isMember } from "@/lib/members";
import { checkBearer } from "./token";

// Everything here takes the service-role client: nobody else can read the keys table.

const hash = (key: string) => createHash("sha256").update(key).digest("hex");

/** A new Claude key for this person, replacing any earlier one. It is shown once; only its hash is kept. */
export async function createKey(sb: SupabaseClient, userId: string): Promise<string> {
  const key = `gauge_${randomBytes(32).toString("base64url")}`;
  const { error } = await sb
    .from("mcp_tokens")
    .upsert({ user_id: userId, token_hash: hash(key), created_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) throw error;
  return key;
}

export async function deleteKey(sb: SupabaseClient, userId: string): Promise<void> {
  const { error } = await sb.from("mcp_tokens").delete().eq("user_id", userId);
  if (error) throw error;
}

export async function keyMadeAt(sb: SupabaseClient, userId: string): Promise<string | null> {
  const { data, error } = await sb.from("mcp_tokens").select("created_at").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return (data as { created_at: string } | null)?.created_at ?? null;
}

/** The person an `Authorization` header speaks for, or null. The admin's original GAUGE_MCP_TOKEN works alongside keys. */
export async function whoseKey(sb: SupabaseClient, header: string | null, admin: { id: string; token?: string }): Promise<string | null> {
  if (checkBearer(header, admin.token) === "ok") return admin.id;
  const key = header?.match(/^Bearer (gauge_.+)$/)?.[1];
  if (!key) return null;
  const { data, error } = await sb.from("mcp_tokens").select("user_id").eq("token_hash", hash(key)).maybeSingle();
  if (error) throw error;
  const userId = (data as { user_id: string } | null)?.user_id;
  if (!userId) return null;
  const { data: found } = await sb.auth.admin.getUserById(userId);
  const account = found?.user;
  if (!isMember(account, admin.id)) return null;
  if (account?.banned_until && Date.parse(account.banned_until) > Date.now()) return null;
  return userId;
}
