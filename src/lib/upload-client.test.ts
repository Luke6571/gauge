import { afterEach, describe, expect, it, vi } from "vitest";
import { uploadFile } from "./upload-client";

afterEach(() => vi.unstubAllGlobals());

function file(name = "Stars.pdf", type = "application/pdf", size = 1234) {
  return { name, type, size } as File;
}

describe("uploadFile", () => {
  it("presigns, PUTs straight to storage, then completes", async () => {
    const calls: Array<[string, unknown]> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init: RequestInit) => {
        calls.push([url, JSON.parse(String(init.body))]);
        if (url === "/api/files/presign") {
          return Response.json({ uploadUrl: "https://r2/put", headers: { "Content-Type": "application/pdf" }, pendingKey: "o/k.pdf", bucket: "r2" });
        }
        return Response.json({ file: { id: "f1", original_name: "Stars.pdf" } });
      }),
    );
    const put = vi.fn(async () => {});
    const stored = await uploadFile(file(), { nodeId: "n1", put });

    expect(calls[0]).toEqual(["/api/files/presign", { name: "Stars.pdf", size: 1234, mime: "application/pdf" }]);
    expect(put).toHaveBeenCalledWith("https://r2/put", { "Content-Type": "application/pdf" }, expect.anything(), undefined);
    expect(calls[1]).toEqual([
      "/api/files/complete",
      { pendingKey: "o/k.pdf", bucket: "r2", size: 1234, mime: "application/pdf", name: "Stars.pdf", nodeId: "n1" },
    ]);
    expect(stored.id).toBe("f1");
  });

  it("surfaces the server's error message (e.g. storage full)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "Storage full (R2 9.50 GB, B2 9.50 GB used of 9.5 GB each)" }, { status: 507 })));
    await expect(uploadFile(file(), { put: vi.fn() })).rejects.toThrow(/Storage full/);
  });

  it("rejects disallowed types before contacting the server", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    await expect(uploadFile(file("a.zip", "application/zip"), { put: vi.fn() })).rejects.toThrow(/Unsupported/);
    expect(f).not.toHaveBeenCalled();
  });
});
