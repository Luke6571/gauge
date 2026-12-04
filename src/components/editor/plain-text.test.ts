import { describe, expect, it } from "vitest";
import { toPlainText } from "./plain-text";

const doc = [
  { id: "1", type: "heading", props: { level: 1 }, content: [{ type: "text", text: "Tunneling", styles: {} }], children: [] },
  {
    id: "2",
    type: "paragraph",
    props: {},
    content: [
      { type: "text", text: "Rate ", styles: {} },
      { type: "math", props: { tex: "\\Gamma = e^{-2G}" } },
      { type: "link", href: "https://x", content: [{ type: "text", text: "Gamow", styles: {} }] },
    ],
    children: [{ id: "2a", type: "paragraph", props: {}, content: [{ type: "text", text: "nested", styles: {} }], children: [] }],
  },
  { id: "3", type: "equation", props: { tex: "E = h\\nu" }, children: [] },
  { id: "4", type: "codeBlock", props: { language: "python" }, content: [{ type: "text", text: "print(42)", styles: {} }], children: [] },
  { id: "5", type: "image", props: { url: "/api/files/x", caption: "Core of the Sun", name: "sun.png" }, children: [] },
];

describe("toPlainText", () => {
  const text = toPlainText(doc as never);
  it("keeps headings and paragraph text", () => expect(text).toContain("Tunneling"));
  it("keeps inline math as $…$", () => expect(text).toContain("$\\Gamma = e^{-2G}$"));
  it("keeps block equations as $$…$$", () => expect(text).toContain("$$E = h\\nu$$"));
  it("keeps code and link text", () => {
    expect(text).toContain("print(42)");
    expect(text).toContain("Gamow");
  });
  it("keeps nested blocks and image captions", () => {
    expect(text).toContain("nested");
    expect(text).toContain("Core of the Sun");
  });
  it("puts each block on its own line", () => expect(text.split("\n")[0]).toBe("Tunneling"));
});

describe("toPlainText with links and files", () => {
  it("uses a link's visible text and a pdf's name", () => {
    const t = toPlainText([
      { type: "paragraph", content: [{ type: "text", text: "via " }, { type: "nodeLink", props: { targetId: "T" }, content: [{ type: "text", text: "tunneling" }] }] },
      { type: "pdf", props: { url: "/api/files/x", name: "lecture7.pdf" } },
    ] as never);
    expect(t).toBe("via tunneling\nlecture7.pdf");
  });
});
