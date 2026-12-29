import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { accountFrom, isMember } from "@/lib/members";

const PUBLIC_PATHS = ["/login", "/auth/", "/privacy"];

/** Refreshes the Supabase session and keeps out everyone who has not been invited. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Checked against the project's public key (and refreshed when about to expire), without a call to the sign-in service.
  const { data: claims } = await supabase.auth.getClaims();
  const account = accountFrom(claims?.claims);
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(p));
  const isApi = path.startsWith("/api/");

  if (account && !isMember(account, process.env.ALLOWED_USER_ID)) {
    await supabase.auth.signOut();
    // On a public screen they stay put, or login would send them to login for ever.
    if (isPublic) return response;
    const refusal = isApi
      ? NextResponse.json({ error: "Not allowed" }, { status: 401 })
      : NextResponse.redirect(new URL("/login?error=not-invited", request.url));
    // Signing out cleared the cookies on `response`: pass that on, or the browser keeps its sign-in.
    response.cookies.getAll().forEach((c) => refusal.cookies.set(c));
    return refusal;
  }
  if (!account && !isPublic) {
    // The MCP endpoint and the scheduled keep-awake check each authenticate with their own bearer token.
    if (path.startsWith("/api/mcp") || path === "/api/keep-awake") return response;
    if (isApi) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
