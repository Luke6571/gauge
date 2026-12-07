import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  OWNER: "6f1c1d2e-3b4a-4c5d-8e9f-0a1b2c3d4e5f",
  headObject: vi.fn(async (): Promise<{ size: number } | null> => ({ size: 1000 })),
  insert: vi.fn(),
  deleteObject: vi.fn(async () => {}),
  insertError: null as null | { message: string },
}));

vi.mock("@/lib/auth", async (orig) => ({
  ...(await orig<typeof import("@/lib/auth")>()),
  requireMember: async () => ({ user: { id: h.OWNER }, supabase: {} }),
}));
// Only the server may record files: people could otherwise make up sizes and fill, or dodge, the shared limit.
vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabase: () => ({
    from: () => ({
      insert: (row: unknown) => {
        h.insert(row);
        return { select: () => ({ single: async () =>
            h.insertError ? { data: null, error: h.insertError } : { data: { id: "f1", ...(row as object) }, error: null },
        }) };
      },
    }),
  }),
}));
vi.mock("@/lib/storage", () => ({ headObject: h.headObject, deleteObject: h.deleteObject }));

import { POST } from "./route";

const base = { bucket: "r2", size: 1000, mime: "application/pdf", name: "Stars.pdf" };
const req = (body: unknown) => new Request("http://x/api/files/complete", { method: "POST", body: JSON.stringify(body) });

describe("POST /api/files/complete", () => {
  it("records the file when the object exists with the declared size", async () => {
    const res = await POST(req({ ...base, pendingKey: `${h.OWNER}/0b6c7a1e-1111-4222-8333-444455556666.pdf` }));
    expect(res.status).toBe(200);
    expect(h.insert).toHaveBeenCalledWith(expect.objectContaining({ owner_id: h.OWNER, bucket: "r2", size: 1000, original_name: "Stars.pdf" }));
  });
  it("refuses a key outside the owner's prefix", async () => {
    h.insert.mockClear();
    const res = await POST(req({ ...base, pendingKey: "someone-else/0b6c7a1e-1111-4222-8333-444455556666.pdf" }));
    expect(res.status).toBe(400);
    expect(h.insert).not.toHaveBeenCalled();
  });
  it("refuses when the uploaded object is missing or a different size", async () => {
    h.insert.mockClear();
    h.headObject.mockResolvedValueOnce(null);
    const missing = await POST(req({ ...base, pendingKey: `${h.OWNER}/0b6c7a1e-1111-4222-8333-444455556666.pdf` }));
    expect(missing.status).toBe(400);
    h.headObject.mockResolvedValueOnce({ size: 5 });
    const wrong = await POST(req({ ...base, pendingKey: `${h.OWNER}/0b6c7a1e-1111-4222-8333-444455556666.pdf` }));
    expect(wrong.status).toBe(400);
    expect(h.insert).not.toHaveBeenCalled();
  });
  it("deletes the stored object when its size does not match", async () => {
    h.deleteObject.mockClear();
    h.headObject.mockResolvedValueOnce({ size: 5 });
    const key = `${h.OWNER}/0b6c7a1e-1111-4222-8333-444455556666.pdf`;
    await POST(req({ ...base, pendingKey: key }));
    expect(h.deleteObject).toHaveBeenCalledWith("r2", key);
  });
  it("deletes the stored object when the row cannot be inserted", async () => {
    h.deleteObject.mockClear();
    h.insertError = { message: "foreign key violation" };
    const key = `${h.OWNER}/0b6c7a1e-1111-4222-8333-444455556666.pdf`;
    const res = await POST(req({ ...base, pendingKey: key }));
    h.insertError = null;
    expect(res.status).toBe(500);
    expect(h.deleteObject).toHaveBeenCalledWith("r2", key);
  });
});
