import { describe, expect, it } from "vitest";
import { serverEnv } from "./env";

const valid = {
  NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
  SUPABASE_SERVICE_ROLE_KEY: "service",
  ALLOWED_USER_ID: "6f1c1d2e-3b4a-4c5d-8e9f-0a1b2c3d4e5f",
  R2_ACCOUNT_ID: "acct",
  R2_ACCESS_KEY_ID: "id",
  R2_SECRET_ACCESS_KEY: "secret",
  R2_BUCKET: "gauge",
  B2_ENDPOINT: "https://s3.us-west-004.backblazeb2.com",
  B2_KEY_ID: "kid",
  B2_APPLICATION_KEY: "key",
  B2_BUCKET: "gauge-b2",
};

describe("serverEnv", () => {
  it("throws listing missing keys", () => {
    expect(() => serverEnv({})).toThrow(/ALLOWED_USER_ID[\s\S]*R2_BUCKET|R2_BUCKET[\s\S]*ALLOWED_USER_ID/);
  });
  it("returns the parsed object when valid", () => {
    expect(serverEnv(valid)).toMatchObject({ R2_BUCKET: "gauge", ALLOWED_USER_ID: valid.ALLOWED_USER_ID });
  });
  it("rejects a non-uuid ALLOWED_USER_ID", () => {
    expect(() => serverEnv({ ...valid, ALLOWED_USER_ID: "abc" })).toThrow(/ALLOWED_USER_ID/);
  });
});
