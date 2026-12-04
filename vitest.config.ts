import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src"), "server-only": path.resolve(__dirname, "test/stubs/server-only.ts") } },
  test: { environment: "node", testTimeout: 30_000, include: ["src/**/*.test.{ts,tsx}", "test/**/*.test.ts"], exclude: ["e2e/**", "node_modules/**"] },
});
