import { beforeEach, describe, expect, it, vi } from "vitest";

const OWNER = "6f1c1d2e-3b4a-4c5d-8e9f-0a1b2c3d4e5f";
const OTHER = "11111111-2222-4333-8444-555555555555";
let sessionUser: { id: string; app_metadata?: Record<string, unknown>; user_metadata?: Record<string, unknown> } | null = null;
let networkChecks = 0;

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabase: async () => ({
    auth: {
      // The token's own claims, checked locally against the project's public key: no call to Supabase.
      getClaims: async () => ({ data: sessionUser ? { claims: { sub: sessionUser.id, app_metadata: sessionUser.app_metadata, user_metadata: sessionUser.user_metadata } } : null, error: null }),
      // Asks Supabase's sign-in service on every call (about half a second): requireMember must not use it.
      getUser: async () => {
        networkChecks++;
        return { data: { user: sessionUser }, error: null };
      },
    },
  }),
}));
vi.mock("@/lib/env", () => ({ serverEnv: () => ({ ALLOWED_USER_ID: OWNER }) }));

import { requireAdmin, requireMember, UnauthorizedError } from "./auth";

const INVITED = { id: OTHER, app_metadata: { gauge_member: true } };

beforeEach(() => {
  sessionUser = null;
  networkChecks = 0;
});

describe("requireMember", () => {
  it("rejects when nobody is signed in", async () => {
    await expect(requireMember()).rejects.toBeInstanceOf(UnauthorizedError);
  });
  it("rejects an account that was not invited", async () => {
    sessionUser = { id: OTHER };
    await expect(requireMember()).rejects.toBeInstanceOf(UnauthorizedError);
  });
  it("lets in the admin", async () => {
    sessionUser = { id: OWNER };
    expect(await requireMember()).toMatchObject({ user: { id: OWNER }, isAdmin: true });
  });
  it("lets in an invited person, who is not the admin", async () => {
    sessionUser = INVITED;
    expect(await requireMember()).toMatchObject({ user: { id: OTHER }, isAdmin: false });
  });
  it("checks the sign-in from the token, without asking Supabase's sign-in service", async () => {
    sessionUser = INVITED;
    await requireMember();
    expect(networkChecks).toBe(0);
  });
});

describe("decay", () => {
  it("is off until the person turns it on", async () => {
    sessionUser = INVITED;
    expect((await requireMember()).decay).toBe(false);
    sessionUser = { ...INVITED, user_metadata: { decay: true } };
    expect((await requireMember()).decay).toBe(true);
  });
});

describe("requireAdmin", () => {
  it("lets in the admin", async () => {
    sessionUser = { id: OWNER };
    expect((await requireAdmin()).user.id).toBe(OWNER);
  });
  it("rejects an invited person", async () => {
    sessionUser = INVITED;
    await expect(requireAdmin()).rejects.toBeInstanceOf(UnauthorizedError);
  });
});
