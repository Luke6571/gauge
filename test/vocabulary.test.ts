import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Words the user must never see: Gauge speaks in fields and particles.
const BANNED = /\b(topics?|concepts?|details?|pages?)\b/i;
const ROOT = path.resolve(__dirname, "../src");

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) return p.endsWith(path.join("app", "api", "mcp")) ? [] : files(p); // MCP text is read by Claude, not the user
    return /\.tsx?$/.test(p) && !/\.test\.tsx?$/.test(p) ? [p] : [];
  });

const PATTERNS = [
  />([^<>{}=;()|&]+)</g, // JSX text
  /\b(?:aria-label|placeholder|title|label|mainTooltip)=(?:"([^"]*)"|\{`([^`]*)`\}|\{"([^"]*)"\})/g,
  /window\.(?:alert|confirm|prompt)\(\s*[`"']([^`"']*)/g,
  /new Error\(\s*[`"]([^`"]*)/g, // errors reach the user through actions
  /export const [A-Z_]+ = [`"]([^`"]*)/g, // shared messages

];

describe("user-facing words", () => {
  it("never say topic, concept, detail or page", () => {
    const hits: string[] = [];
    for (const f of files(ROOT)) {
      readFileSync(f, "utf8")
        .split("\n")
        .forEach((line, i) => {
          for (const re of PATTERNS)
            for (const m of line.matchAll(re)) {
              const text = m.slice(1).filter(Boolean).join(" ");
              if (BANNED.test(text)) hits.push(`${path.relative(ROOT, f)}:${i + 1}: ${text.trim()}`);
            }
        });
    }
    expect(hits).toEqual([]);
  });
});
