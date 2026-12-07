import { describe, expect, it, vi } from "vitest";

const { OWNER } = vi.hoisted(() => ({ OWNER: "6f1c1d2e-3b4a-4c5d-8e9f-0a1b2c3d4e5f" }));
const { presignUpload, putObject } = vi.hoisted(() => ({
  presignUpload: vi.fn(async () => ({ url: "https://r2.example/put", headers: { "Content-Type": "application/pdf" } })),
  putObject: vi.fn(),
}));

vi.mock("@/lib/auth", async (orig) => ({
  ...(await orig<typeof import("@/lib/auth")>()),
  requireMember: async () => ({ user: { id: OWNER }, supabase: {} }),
}));
vi.mock("@/lib/storage", () => ({
  getUsage: async () => ({ supabase: 0, r2: 0, b2: 0 }),
  presignUpload,
  putObject,
}));

import { POST } from "./route";

function req(body: unknown) {
  return new Request("http://localhost/api/files/presign", { method: "POST", body: JSON.stringify(body) });
}

describe("POST /api/files/presign", () => {
  it("presigns a 150 MB PDF to R2 without the server touching the bytes", async () => {
    const res = await POST(req({ name: "Stars.pdf", size: 150 * 1024 ** 2, mime: "application/pdf" }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.bucket).toBe("r2");
    expect(json.uploadUrl).toBe("https://r2.example/put");
    expect(json.pendingKey).toMatch(new RegExp(`^${OWNER}/[0-9a-f-]{36}\\.pdf$`));
    expect(presignUpload).toHaveBeenCalledOnce();
    expect(putObject).not.toHaveBeenCalled();
  });
  it("rejects a zip with 400", async () => {
    const res = await POST(req({ name: "a.zip", size: 10, mime: "application/zip" }));
    expect(res.status).toBe(400);
  });
  it("rejects a malformed body with 400", async () => {
    const res = await POST(req({ name: "a.pdf" }));
    expect(res.status).toBe(400);
  });
});
