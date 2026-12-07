import Link from "next/link";
import { serverEnv } from "@/lib/env";
import { accountFrom, isMember } from "@/lib/members";
import { createServerSupabase } from "@/lib/supabase/server";

/** "Review (n)" in the header: how many of Claude's suggestions are waiting for a yes or no. */
export async function ReviewCount() {
  const sb = await createServerSupabase();
  const { data } = await sb.auth.getClaims();
  if (!isMember(accountFrom(data?.claims), serverEnv().ALLOWED_USER_ID)) return null;
  const [links, pages] = await Promise.all([
    sb.from("links").select("id", { count: "exact", head: true }).eq("status", "suggested"),
    sb.from("suggestions").select("id", { count: "exact", head: true }).eq("kind", "new_page").eq("status", "pending"),
  ]);
  const n = (links.count ?? 0) + (pages.count ?? 0);
  return (
    <Link
      href="/review"
      aria-label={n ? `Review (${n})` : "Review"}
      className="flex items-center gap-2 rounded-md px-1 py-2 md:px-3 text-[var(--muted)] hover:text-[var(--ink)]"
    >
      Review
      {n > 0 && (
        <span className="rounded-full border border-dashed border-[var(--accent)] px-2 font-mono text-[11px] text-[var(--ink)]">{n}</span>
      )}
    </Link>
  );
}
