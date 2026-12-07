import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakeSupabase } from "../../test/fakes/supabase";
import { invite, listPeople, remove } from "./people";

type Account = { id: string; email: string; app_metadata: Record<string, unknown>; last_sign_in_at?: string; ban_duration?: string };
let accounts: Account[];
let world: ReturnType<typeof fakeSupabase>;
let sb: SupabaseClient;
let failWith: Error | null;
const createUser = vi.fn();

beforeEach(() => {
  failWith = null;
  accounts = [
    { id: "sam", email: "sam@gmail.com", app_metadata: { gauge_member: true } },
    { id: "gone", email: "gone@gmail.com", app_metadata: { gauge_member: false, provider: "google" }, last_sign_in_at: "2026-12-01" },
    { id: "admin", email: "me@example.com", app_metadata: {}, last_sign_in_at: "2026-12-01" },
    { id: "alex", email: "alex@gmail.com", app_metadata: { gauge_member: true }, last_sign_in_at: "2026-12-02" },
  ];
  world = fakeSupabase({ mcp_tokens: [{ user_id: "sam", token_hash: "h" }, { user_id: "alex", token_hash: "i" }] });
  createUser.mockReset().mockImplementation(async (u: Account) => {
    accounts.push({ ...u, id: "new" });
    return { data: { user: { id: "new" } }, error: null };
  });
  sb = {
    ...world,
    auth: {
      admin: {
        listUsers: async ({ page, perPage }: { page: number; perPage: number }) =>
          failWith ? { data: { users: [] }, error: failWith } : { data: { users: accounts.slice((page - 1) * perPage, page * perPage) }, error: null },
        createUser,
        // Like Supabase: app_metadata is merged, not replaced.
        updateUserById: async (id: string, patch: Partial<Account>) => {
          const u = accounts.find((x) => x.id === id)!;
          Object.assign(u, patch, { app_metadata: { ...u.app_metadata, ...patch.app_metadata } });
          return { error: null };
        },
      },
    },
  } as never;
});
const account = (id: string) => accounts.find((a) => a.id === id)!;

describe("invite", () => {
  it("makes an account ready for Google sign-in, whatever the capitals and spaces", async () => {
    expect(await invite(sb, " New@Gmail.com ")).toBe("new");
    expect(createUser).toHaveBeenCalledWith({ email: "new@gmail.com", email_confirm: true, app_metadata: { gauge_member: true } });
  });
  it.each(["nope", "", "a@b c.com"])("refuses %j", async (bad) => {
    await expect(invite(sb, bad)).rejects.toThrow("That doesn't look like an email address.");
    expect(createUser).not.toHaveBeenCalled();
  });
  it("lets someone removed back in, with the same account and so the same notes", async () => {
    expect(await invite(sb, "GONE@gmail.com")).toBeNull();
    expect(createUser).not.toHaveBeenCalled();
    expect(account("gone")).toMatchObject({ ban_duration: "none", app_metadata: { gauge_member: true, provider: "google" } });
  });
  it("does nothing new for someone already invited", async () => {
    await invite(sb, "sam@gmail.com");
    expect(createUser).not.toHaveBeenCalled();
    expect(accounts).toHaveLength(4);
  });
  it("passes on Supabase's errors", async () => {
    failWith = new Error("down");
    await expect(invite(sb, "x@gmail.com")).rejects.toThrow("down");
  });
});

describe("remove", () => {
  it("shuts the person out, turns off only their Claude key, and keeps the account", async () => {
    await remove(sb, "sam", "admin");
    expect(account("sam")).toMatchObject({ ban_duration: "876000h", app_metadata: { gauge_member: false } });
    expect(world.db().mcp_tokens.map((k) => k.user_id)).toEqual(["alex"]);
  });
  it("never removes the admin", async () => {
    await expect(remove(sb, "admin", "admin")).rejects.toThrow("You can't remove yourself.");
    expect(account("admin").ban_duration).toBeUndefined();
  });
});

describe("listPeople", () => {
  it("shows the admin first, then invited people, not those removed", async () => {
    expect(await listPeople(sb, "admin")).toEqual([
      { id: "admin", email: "me@example.com", isAdmin: true, joined: true },
      { id: "alex", email: "alex@gmail.com", isAdmin: false, joined: true },
      { id: "sam", email: "sam@gmail.com", isAdmin: false, joined: false },
    ]);
  });
  it("reads every account, however many", async () => {
    for (let i = 0; i < 1200; i++) accounts.push({ id: `p${i}`, email: `p${i}@x.com`, app_metadata: { gauge_member: true } });
    expect(await listPeople(sb, "admin")).toHaveLength(1203);
  });
});
