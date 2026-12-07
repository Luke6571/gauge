import { beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  Object.entries({
    NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
    SUPABASE_SERVICE_ROLE_KEY: "service",
    ALLOWED_USER_ID: "6f1c1d2e-3b4a-4c5d-8e9f-0a1b2c3d4e5f",
    R2_ACCOUNT_ID: "acct",
    R2_ACCESS_KEY_ID: "AKIAFAKE",
    R2_SECRET_ACCESS_KEY: "secret",
    R2_BUCKET: "gauge",
    B2_ENDPOINT: "https://s3.us-west-004.backblazeb2.com",
    B2_KEY_ID: "kid",
    B2_APPLICATION_KEY: "key",
    B2_BUCKET: "gauge-b2",
  }).forEach(([k, v]) => vi.stubEnv(k, v));
});

import { presignUpload } from "./index";

describe("presignUpload", () => {
  it.each(["r2", "b2"] as const)("signs a %s PUT without a precomputed (empty-body) checksum", async (bucket) => {
    const { url } = await presignUpload(bucket, "o/k.pdf", "application/pdf", 1000);
    expect(url).not.toMatch(/x-amz-checksum/i);
    expect(url).not.toMatch(/x-amz-sdk-checksum-algorithm/i);
  });
  it.each(["r2", "b2"] as const)("signs the size of a %s PUT, so nothing bigger can be uploaded with it", async (bucket) => {
    const { url } = await presignUpload(bucket, "o/k.pdf", "application/pdf", 1000);
    expect(new URL(url).searchParams.get("X-Amz-SignedHeaders")).toContain("content-length");
  });
});
