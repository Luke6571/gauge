import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { signInError } from "@/lib/sign-in-errors";
import { createServerSupabase } from "@/lib/supabase/server";

/** Handles Google sign-in (`?code=` or `?error=`) and both email-link styles: PKCE `?code=` and `?token_hash=&type=`. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  if (params.has("error")) return NextResponse.redirect(new URL(`/login?error=${signInError(params.get("error_code"))}`, request.url));
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;
  const supabase = await createServerSupabase();

  let ok = false;
  if (tokenHash && type) ok = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
  else if (code) ok = !(await supabase.auth.exchangeCodeForSession(code)).error;

  return NextResponse.redirect(new URL(ok ? "/" : "/login?error=link", request.url));
}
