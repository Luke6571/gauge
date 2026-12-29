import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ limit: vi.fn(async () => ({ error: null as null | { message: string } })) }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabase: () => ({ from: () => ({ select: () => ({ limit: h.limit }) }) }),
}));
import { GET } from "./route";

const call = (authorization?: string) =>
  GET(new NextRequest("http://x/api/keep-awake", { headers: authorization ? { authorization } : {} }));

beforeEach(() => {
  h.limit.mockClear();
  vi.stubEnv("CRON_SECRET", "a-long-random-secret");
});

describe("GET /api/keep-awake", () => {
  it("reads from the database when the schedule calls", async () => {
    expect((await call("Bearer a-long-random-secret")).status).toBe(200);
    expect(h.limit).toHaveBeenCalledOnce();
  });
  it.each([undefined, "Bearer wrong"])("turns away anyone else (%s)", async (auth) => {
    expect((await call(auth)).status).toBe(401);
    expect(h.limit).not.toHaveBeenCalled();
  });
  it("stays shut when no secret is set", async () => {
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
    expect((await call("Bearer undefined")).status).toBe(401);
  });
  it("reports a failure when the database doesn't answer", async () => {
    h.limit.mockResolvedValueOnce({ error: { message: "fetch failed" } });
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    expect((await call("Bearer a-long-random-secret")).status).toBe(503);
  });
});
