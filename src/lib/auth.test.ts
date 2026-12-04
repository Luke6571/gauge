import { beforeEach, describe, expect, it, vi } from "vitest";

const OWNER = "6f1c1d2e-3b4a-4c5d-8e9f-0a1b2c3d4e5f";
const OTHER = "11111111-2222-4333-8444-555555555555";
let sessionUser: { id: string } | null = null;

vi.mock("@/lib/supabase/server", () => ({
  createServerSupabase: async () => ({
    auth: { getUser: async () => ({ data: { user: sessionUser }, error: null }) },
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
});
