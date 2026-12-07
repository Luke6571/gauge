import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getClaims: async () => ({ data: null }) } }) }));
import { proxy } from "./proxy";

const goesTo = async (path: string) => (await proxy(new NextRequest(`http://x${path}`))).headers.get("location");

describe("someone not signed in", () => {
  it.each(["/login", "/privacy"])("can open %s", async (path) => expect(await goesTo(path)).toBeNull());
  it.each(["/", "/settings", "/node/1"])("is sent from %s to login", async (path) => expect(await goesTo(path)).toBe("http://x/login"));
});
