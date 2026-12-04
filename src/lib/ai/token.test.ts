import { describe, expect, it } from "vitest";
import { checkBearer } from "./token";

describe("checkBearer", () => {
  const secret = "s3cret-token-value-0123456789";
  it("accepts only the exact token", () => {
    expect(checkBearer(`Bearer ${secret}`, secret)).toBe("ok");
    expect(checkBearer(`Bearer ${secret}x`, secret)).toBe("unauthorized");
    expect(checkBearer("Bearer nope", secret)).toBe("unauthorized");
    expect(checkBearer(null, secret)).toBe("unauthorized");
    expect(checkBearer(secret, secret)).toBe("unauthorized");
  });
  it("is switched off when no token (or a too-short one) is configured", () => {
    expect(checkBearer("Bearer x", undefined)).toBe("not configured");
    expect(checkBearer("Bearer short", "short")).toBe("not configured");
  });
});
