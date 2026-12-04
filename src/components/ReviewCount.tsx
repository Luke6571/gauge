import Link from "next/link";
import { isOwner } from "@/lib/auth";
import { serverEnv } from "@/lib/env";
import { createServerSupabase } from "@/lib/supabase/server";

/** "Review (n)" in the header: how many of Claude's suggestions are waiting for a yes or no. */
export async function ReviewCount() {
  const sb = await createServerSupabase();
  const { data } = await sb.auth.getUser();
  if (!isOwner(data.user?.id, serverEnv().ALLOWED_USER_ID)) return null;
  const [links, pages] = await Promise.all([
    sb.from("links").select("id", { count: "exact", head: true }).eq("status", "suggested"),
    sb.from("suggestions").select("id", { count: "exact", head: true }).eq("kind", "new_page").eq("status", "pending"),
  ]);
  const n = (links.count ?? 0) + (pages.count ?? 0);
  return (
    <Link href="/review" className="text-neutral-500 hover:text-black">
      Review{n ? ` (${n})` : ""}
    </Link>
  );
}
