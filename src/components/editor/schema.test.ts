// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/client-only", () => ({ PdfViewer: () => null }));
vi.mock("@/app/actions", () => ({}));

import { schema } from "./schema";

/** Copy of BlockNote 0.57's MIME matcher (core dist `Yr`). */
function mimeMatches(a: string, b: string): boolean {
  const [a0, a1] = a.split("/");
  const [b0, b1] = b.split("/");
  return a1 === "*" || b1 === "*" ? a0 === b0 : (a0 === "*" || b0 === "*" || a0 === b0) && a1 === b1;
}

/** BlockNote's rule for dropped/pasted files: first block spec whose fileBlockAccept matches wins, else "file". */
function blockTypeFor(mime: string, name: string): string {
  for (const spec of Object.values(schema.blockSpecs)) {
    for (const accept of (spec.implementation.meta as { fileBlockAccept?: string[] }).fileBlockAccept ?? []) {
      const ok = accept.startsWith(".") ? "." + name.split(".").pop() === accept : mimeMatches(mime, accept);
      if (ok) return spec.config.type;
    }
  }
  return "file";
}

describe("file drop → block type", () => {
  it("PDFs become pdf blocks", () => expect(blockTypeFor("application/pdf", "lecture.pdf")).toBe("pdf"));
  it("images stay image blocks", () => expect(blockTypeFor("image/png", "a.png")).toBe("image"));
  it("anything else becomes a file block", () => expect(blockTypeFor("application/zip", "a.zip")).toBe("file"));
});

describe("schema", () => {
  it("has inline page links and math", () => {
    expect(Object.keys(schema.inlineContentSpecs)).toEqual(expect.arrayContaining(["nodeLink", "math"]));
  });
});
