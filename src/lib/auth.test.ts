import { beforeEach, describe, expect, it, vi } from "vitest";

const OWNER = "6f1c1d2e-3b4a-4c5d-8e9f-0a1b2c3d4e5f";
const OTHER = "11111111-2222-4333-8444-555555555555";
let sessionUser: { id: string } | null = null;
let networkChecks = 0;

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabase: async () => ({
    auth: {
      // The token's own claims, checked locally against the project's public key: no call to Supabase.
      getClaims: async () => ({ data: sessionUser ? { claims: { sub: sessionUser.id } } : null, error: null }),
      // Asks Supabase's sign-in service on every call (about half a second): requireOwner must not use it.
      getUser: async () => {
        networkChecks++;
        return { data: { user: sessionUser }, error: null };
      },
    },
  }),
}));
vi.mock("@/lib/env", () => ({ serverEnv: () => ({ ALLOWED_USER_ID: OWNER }) }));

import { isOwner, requireOwner, UnauthorizedError } from "./auth";

describe("isOwner", () => {
  it("is false without a user", () => expect(isOwner(undefined, OWNER)).toBe(false));
  it("is true for the allowed user", () => expect(isOwner(OWNER, OWNER)).toBe(true));
  it("is false for any other user", () => expect(isOwner(OTHER, OWNER)).toBe(false));
});

describe("requireOwner", () => {
  beforeEach(() => {
    sessionUser = null;
    networkChecks = 0;
  });
  it("rejects when nobody is signed in", async () => {
    await expect(requireOwner()).rejects.toBeInstanceOf(UnauthorizedError);
  });
  it("rejects a signed-in user who is not the owner", async () => {
    sessionUser = { id: OTHER };
    await expect(requireOwner()).rejects.toBeInstanceOf(UnauthorizedError);
  });
  it("returns the user and client for the owner", async () => {
    sessionUser = { id: OWNER };
    const { user } = await requireOwner();
    expect(user.id).toBe(OWNER);
  });
  it("checks the sign-in from the token, without asking Supabase's sign-in service", async () => {
    sessionUser = { id: OWNER };
    await requireOwner();
    expect(networkChecks).toBe(0);
  });
});
