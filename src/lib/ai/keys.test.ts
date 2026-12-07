import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it } from "vitest";
import { fakeSupabase } from "../../../test/fakes/supabase";
import { createKey, deleteKey, keyMadeAt, whoseKey } from "./keys";

const ADMIN = { id: "admin", token: "an-admin-token-that-is-long-enough" };
type Account = { id: string; app_metadata: Record<string, unknown>; banned_until?: string };
let accounts: Record<string, Account>;
let world: ReturnType<typeof fakeSupabase>;
let sb: SupabaseClient;
const ask = (key: string | null, admin: { id: string; token?: string } = ADMIN) => whoseKey(sb, key === null ? null : `Bearer ${key}`, admin);

beforeEach(() => {
  accounts = { sam: { id: "sam", app_metadata: { gauge_member: true } }, admin: { id: "admin", app_metadata: {} } };
  world = fakeSupabase({ mcp_tokens: [] });
  sb = {
    ...world,
    auth: { admin: { getUserById: async (id: string) => (accounts[id] ? { data: { user: accounts[id] }, error: null } : { data: { user: null }, error: { message: "no" } }) } },
  } as never;
});

describe("making a key", () => {
  it("gives a long random key and stores only its hash", async () => {
    const key = await createKey(sb, "sam");
    expect(key).toMatch(/^gauge_[A-Za-z0-9_-]{43}$/);
    expect(world.db().mcp_tokens).toEqual([expect.objectContaining({ user_id: "sam", token_hash: createHash("sha256").update(key).digest("hex") })]);
    expect(JSON.stringify(world.db())).not.toContain(key);
  });
  it("replaces the earlier one", async () => {
    const first = await createKey(sb, "sam");
    const second = await createKey(sb, "sam");
    expect(await ask(first)).toBeNull();
    expect(await ask(second)).toBe("sam");
  });
  it("says when it was made, until it is turned off", async () => {
    expect(await keyMadeAt(sb, "sam")).toBeNull();
    const key = await createKey(sb, "sam");
    expect(Date.parse((await keyMadeAt(sb, "sam"))!)).toBeGreaterThan(0);
    await deleteKey(sb, "sam");
    expect(await keyMadeAt(sb, "sam")).toBeNull();
    expect(await ask(key)).toBeNull();
  });
});

describe("whose key", () => {
  it("knows the admin's original token", async () => expect(await ask(ADMIN.token)).toBe("admin"));
  it("works with no original token set", async () => {
    const key = await createKey(sb, "sam");
    expect(await ask(key, { id: "admin" })).toBe("sam");
    expect(await ask("", { id: "admin" })).toBeNull();
  });
  it("lets the admin make a key too", async () => expect(await ask(await createKey(sb, "admin"))).toBe("admin"));
  it.each([null, "", "wrong", "gauge_wrong"])("refuses %j", async (k) => expect(await ask(k)).toBeNull());
  it("refuses someone removed", async () => {
    const key = await createKey(sb, "sam");
    accounts.sam.app_metadata = { gauge_member: false };
    expect(await ask(key)).toBeNull();
  });
  it("refuses someone banned, and accepts them once the ban is over", async () => {
    const key = await createKey(sb, "sam");
    accounts.sam.banned_until = "2999-01-01T00:00:00Z";
    expect(await ask(key)).toBeNull();
    accounts.sam.banned_until = "2001-01-01T00:00:00Z";
    expect(await ask(key)).toBe("sam");
  });
  it("refuses a deleted account", async () => {
    const key = await createKey(sb, "sam");
    delete accounts.sam;
    expect(await ask(key)).toBeNull();
  });
});
