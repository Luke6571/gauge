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
});
