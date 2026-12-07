import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const h = vi.hoisted(() => ({
  verifyOtp: vi.fn(async (_args: { type: string; token_hash: string }) => ({ error: null as null | { message: string } })),
  exchangeCodeForSession: vi.fn(async (_code: string) => ({ error: null })),
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabase: async () => ({ auth: { verifyOtp: h.verifyOtp, exchangeCodeForSession: h.exchangeCodeForSession } }),
}));

import { GET } from "./route";

describe("GET /auth/callback", () => {
  it("verifies a token_hash link and goes home", async () => {
    const res = await GET(new NextRequest("http://x/auth/callback?token_hash=abc&type=magiclink"));
    expect(h.verifyOtp).toHaveBeenCalledWith({ type: "magiclink", token_hash: "abc" });
    expect(res.headers.get("location")).toBe("http://x/");
  });
  it("exchanges a PKCE code and goes home", async () => {
    const res = await GET(new NextRequest("http://x/auth/callback?code=xyz"));
    expect(h.exchangeCodeForSession).toHaveBeenCalledWith("xyz");
    expect(res.headers.get("location")).toBe("http://x/");
  });
  it("sends a bad link back to login", async () => {
    h.verifyOtp.mockResolvedValueOnce({ error: { message: "expired" } });
    const res = await GET(new NextRequest("http://x/auth/callback?token_hash=old&type=magiclink"));
    expect(res.headers.get("location")).toBe("http://x/login?error=link");
  });
  it.each(["signup_disabled", "user_banned"])("says the account isn't invited when Supabase answers %s", async (code) => {
    const res = await GET(new NextRequest(`http://x/auth/callback?error=access_denied&error_code=${code}`));
    expect(res.headers.get("location")).toBe("http://x/login?error=not-invited");
  });
  it("says Google didn't finish for any other error, such as cancelling", async () => {
    const res = await GET(new NextRequest("http://x/auth/callback?error=access_denied&error_description=cancelled"));
    expect(res.headers.get("location")).toBe("http://x/login?error=google");
  });
  it("still says an expired email link didn't work", async () => {
    const res = await GET(new NextRequest("http://x/auth/callback?error=access_denied&error_code=otp_expired"));
    expect(res.headers.get("location")).toBe("http://x/login?error=link");
  });
});
