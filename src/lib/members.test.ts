import { describe, expect, it } from "vitest";
import { isMember } from "./members";

const ADMIN = "6f1c1d2e-3b4a-4c5d-8e9f-0a1b2c3d4e5f";
const OTHER = "11111111-2222-4333-8444-555555555555";

describe("isMember", () => {
  it("is false when nobody is signed in", () => expect(isMember(null, ADMIN)).toBe(false));
  it("is true for the admin, who needs no mark", () => expect(isMember({ id: ADMIN }, ADMIN)).toBe(true));
  it("is true for an invited account", () => expect(isMember({ id: OTHER, app_metadata: { gauge_member: true } }, ADMIN)).toBe(true));
  it.each([undefined, {}, { gauge_member: false }, { gauge_member: "true" }])("is false for an account marked %j", (app_metadata) =>
    expect(isMember({ id: OTHER, app_metadata }, ADMIN)).toBe(false),
  );
  it("is false when neither id is known", () => expect(isMember({}, undefined)).toBe(false));
});
