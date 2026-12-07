import { expect, it, vi } from "vitest";

let claims: { sub: string } | null = null;
vi.mock("@/lib/supabase/server", () => ({ createServerSupabase: async () => ({ auth: { getClaims: async () => ({ data: claims && { claims } }) } }) }));
vi.mock("./SignOut", () => ({ SignOut: () => null }));
import { HeaderLogOut } from "./HeaderLogOut";

it("offers to log out only when someone is signed in", async () => {
  expect(await HeaderLogOut()).toBeNull();
  claims = { sub: "sam" };
  expect(await HeaderLogOut()).not.toBeNull();
});
