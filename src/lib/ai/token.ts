import { createHash, timingSafeEqual } from "node:crypto";

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Gate for the private connector: `Authorization: Bearer <GAUGE_MCP_TOKEN>`, compared in constant time. */
export function checkBearer(header: string | null, expected: string | undefined): "ok" | "unauthorized" | "not configured" {
  if (!expected || expected.length < 24) return "not configured";
  const m = header?.match(/^Bearer (.+)$/);
  if (!m) return "unauthorized";
  return timingSafeEqual(digest(m[1]), digest(expected)) ? "ok" : "unauthorized";
}
