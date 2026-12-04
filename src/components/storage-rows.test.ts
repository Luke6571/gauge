import { describe, expect, it } from "vitest";
import { formatBytes, storageRows } from "./storage-rows";

const GB = 1024 ** 3;

describe("storageRows", () => {
  it("reports each bucket against its cap, plus a total", () => {
    const rows = storageRows({ supabase: 0.5 * GB, r2: 4.75 * GB, b2: 0 });
    expect(rows.map((r) => r.label)).toEqual(["Cloudflare R2", "Backblaze B2", "Supabase (small images)", "Total"]);
    expect(rows[0]).toMatchObject({ used: 4.75 * GB, cap: 9.5 * GB, percent: 50 });
    expect(rows[2]).toMatchObject({ cap: 1 * GB, percent: 50 });
    expect(rows[3]).toMatchObject({ used: 5.25 * GB, cap: 20 * GB });
  });
  it("caps the percentage at 100", () => {
    expect(storageRows({ supabase: 0, r2: 10 * GB, b2: 0 })[0].percent).toBe(100);
  });
});

describe("formatBytes", () => {
  it("formats sizes readably", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(4.75 * GB)).toBe("4.75 GB");
  });
});
