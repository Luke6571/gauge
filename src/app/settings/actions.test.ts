import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  me: { id: "sam", admin: false },
  people: { invite: vi.fn(), remove: vi.fn() },
  keys: { createKey: vi.fn(async () => "gauge_x"), deleteKey: vi.fn() },
  service: { service: true },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabase: async () => ({ auth: { getClaims: async () => ({ data: h.me.id ? { claims: { sub: h.me.id, app_metadata: { gauge_member: true } } } : null }) } }) }));
vi.mock("@/lib/env", () => ({ serverEnv: () => ({ ALLOWED_USER_ID: "admin" }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabase: () => h.service }));
vi.mock("@/lib/people", () => h.people);
vi.mock("@/lib/ai/keys", () => h.keys);

import { deleteKeyAction, inviteAction, makeKeyAction, removeAction } from "./actions";

beforeEach(() => {
  h.me.id = "sam";
  vi.clearAllMocks();
});

describe("inviting and removing", () => {
  it("is refused to anyone but the admin", async () => {
    expect((await inviteAction("x@y.com")).ok).toBe(false);
    expect((await removeAction("alex")).ok).toBe(false);
    expect(h.people.invite).not.toHaveBeenCalled();
    expect(h.people.remove).not.toHaveBeenCalled();
  });
  it("works for the admin", async () => {
    h.me.id = "admin";
    expect((await inviteAction("x@y.com")).ok).toBe(true);
    expect((await removeAction("alex")).ok).toBe(true);
    expect(h.people.invite).toHaveBeenCalledWith(h.service, "x@y.com");
    expect(h.people.remove).toHaveBeenCalledWith(h.service, "alex", "admin");
  });
});

describe("Claude keys", () => {
  it("are made and turned off for whoever is signed in, whatever the browser sends", async () => {
    const sneaky = makeKeyAction as (id?: string) => ReturnType<typeof makeKeyAction>;
    expect(await sneaky("alex")).toEqual({ ok: true, data: "gauge_x" });
    expect(h.keys.createKey).toHaveBeenCalledWith(h.service, "sam");
    await (deleteKeyAction as (id?: string) => unknown)("alex");
    expect(h.keys.deleteKey).toHaveBeenCalledWith(h.service, "sam");
  });
  it("are refused when nobody is signed in", async () => {
    h.me.id = "";
    expect((await makeKeyAction()).ok).toBe(false);
    expect(h.keys.createKey).not.toHaveBeenCalled();
  });
});
