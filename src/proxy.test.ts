import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

type Cookies = { setAll: (c: { name: string; value: string; options: object }[]) => void };
let claims: object | null;
vi.mock("@supabase/ssr", () => ({
  createServerClient: (_url: string, _key: string, { cookies }: { cookies: Cookies }) => ({
    auth: {
      getClaims: async () => ({ data: claims && { claims } }),
      signOut: async () => cookies.setAll([{ name: "sb-auth", value: "", options: { maxAge: 0 } }]),
    },
  }),
}));
import { proxy } from "./proxy";

const visit = (path: string) => proxy(new NextRequest(`http://x${path}`));
const goesTo = async (path: string) => (await visit(path)).headers.get("location");

beforeEach(() => {
  claims = null;
  vi.stubEnv("ALLOWED_USER_ID", "admin");
});

describe("someone not signed in", () => {
  it.each(["/login", "/privacy"])("can open %s", async (path) => expect(await goesTo(path)).toBeNull());
  it.each(["/", "/settings", "/node/1"])("is sent from %s to login", async (path) => expect(await goesTo(path)).toBe("http://x/login"));
  it("reaches the keep-awake check, which has its own secret", async () => expect((await visit("/api/keep-awake")).status).toBe(200));
  it("gets nothing from the rest of the API", async () => expect((await visit("/api/files/1")).status).toBe(401));
});

describe("someone invited", () => {
  it("gets in", async () => {
    claims = { sub: "sam", app_metadata: { gauge_member: true } };
    expect(await goesTo("/")).toBeNull();
  });
});

describe("someone signed in but not invited", () => {
  beforeEach(() => void (claims = { sub: "eve" }));
  it("is told so on the login screen, and signed out", async () => {
    const res = await visit("/");
    expect(res.headers.get("location")).toBe("http://x/login?error=not-invited");
    expect(res.headers.get("set-cookie")).toMatch(/sb-auth=;.*Max-Age=0/);
  });
  it("isn't sent from login to login for ever", async () => {
    const res = await visit("/login?error=not-invited");
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("set-cookie")).toMatch(/sb-auth=;.*Max-Age=0/);
  });
  it("gets nothing from the API, and is signed out", async () => {
    const res = await visit("/api/files/1");
    expect(res.status).toBe(401);
    expect(res.headers.get("set-cookie")).toMatch(/sb-auth=;.*Max-Age=0/);
  });
});
