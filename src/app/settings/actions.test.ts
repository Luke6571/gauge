import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  me: { id: "sam", admin: false },
  people: { invite: vi.fn(), remove: vi.fn() },
  keys: { createKey: vi.fn(async () => "gauge_x"), deleteKey: vi.fn() },
  service: { service: true },
  auth: { updateUser: vi.fn(async () => ({ error: null as Error | null })), refreshSession: vi.fn(async () => ({ error: null as Error | null })) },
  samples: { loadSamples: vi.fn(async () => ({ created: 1 })) },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabase: async () => ({ auth: { ...h.auth, getClaims: async () => ({ data: h.me.id ? { claims: { sub: h.me.id, app_metadata: { gauge_member: true } } } : null }) } }) }));
vi.mock("@/lib/env", () => ({ serverEnv: () => ({ ALLOWED_USER_ID: "admin" }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabase: () => h.service }));
vi.mock("@/lib/people", () => h.people);
vi.mock("@/lib/ai/keys", () => h.keys);
vi.mock("@/lib/samples", () => h.samples);
vi.mock("@/lib/ai/owned", () => ({ ownedClient: (_: unknown, id: string) => ({ ownedBy: id }) }));

import { STARTER } from "@/lib/starter";
import { deleteKeyAction, inviteAction, makeKeyAction, removeAction, setDecayAction } from "./actions";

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

describe("the starter notebook", () => {
  beforeEach(() => void (h.me.id = "admin"));
  it("goes to someone new, as theirs", async () => {
    h.people.invite.mockResolvedValueOnce("new-id");
    await inviteAction("x@y.com");
    expect(h.samples.loadSamples).toHaveBeenCalledWith({ ownedBy: "new-id" }, STARTER);
  });
  it("doesn't go to someone who already had an account", async () => {
    h.people.invite.mockResolvedValueOnce(null);
    await inviteAction("x@y.com");
    expect(h.samples.loadSamples).not.toHaveBeenCalled();
  });
  it("failing doesn't undo the invitation: they can load it themselves", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    h.people.invite.mockResolvedValueOnce("new-id");
    h.samples.loadSamples.mockRejectedValueOnce(new Error("x"));
    expect((await inviteAction("x@y.com")).ok).toBe(true);
    log.mockRestore();
  });
});

describe("turning decay on or off", () => {
  it("saves it to the person's account and renews the sign-in, which carries it", async () => {
    expect((await setDecayAction(true)).ok).toBe(true);
    expect(h.auth.updateUser).toHaveBeenCalledWith({ data: { decay: true } });
    expect(h.auth.refreshSession).toHaveBeenCalled();
  });
  it("says so when it can't be saved", async () => {
    h.auth.updateUser.mockResolvedValueOnce({ error: new Error("down") });
    expect(await setDecayAction(true)).toEqual({ ok: false, error: "down" });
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
