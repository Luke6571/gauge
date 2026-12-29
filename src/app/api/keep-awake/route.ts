import { NextResponse, type NextRequest } from "next/server";
import { createAdminSupabase } from "@/lib/supabase/admin";

/** Called on a schedule (vercel.json): Supabase pauses a free project after a quiet week, so this reads one row. */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }
  const { error } = await createAdminSupabase().from("link_types").select("id").limit(1);
  if (error) {
    console.error("keep-awake: the database didn't answer:", error.message);
    return NextResponse.json({ error: "The database didn't answer" }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}
