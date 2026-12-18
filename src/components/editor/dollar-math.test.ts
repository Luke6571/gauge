// @vitest-environment jsdom
import { BlockNoteEditor } from "@blocknote/core";
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/components/client-only", () => ({ PdfViewer: () => null }));
vi.mock("@/app/actions", () => ({}));

import { DollarMath } from "./dollar-math";
import { schema } from "./schema";

beforeAll(() => {
  // jsdom has no layout; scrolling to the cursor asks for it.
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
  document.elementFromPoint = () => null;
});

const p = (text: string) => ({ type: "paragraph" as const, content: text });

function open(blocks: unknown[] = [{ type: "paragraph" }], at = 0, where: "start" | "end" = "end") {
  const editor = BlockNoteEditor.create({ schema, initialContent: blocks as never, _tiptapOptions: { extensions: [DollarMath] } });
  editor.mount(document.body.appendChild(document.createElement("div")));
  editor.setTextCursorPosition(editor.document[at].id, where);
  const type = (text: string) => {
    for (const ch of text) {
      const view = editor.prosemirrorView!;
      const { from, to } = view.state.selection;
      if (!view.someProp("handleTextInput", (f) => f(view, from, to, ch, () => view.state.tr.insertText(ch, from, to)))) view.dispatch(view.state.tr.insertText(ch, from, to));
    }
  };
  /** Each block as text, with inline maths as ⟨tex⟩ and equations as ⟦tex⟧. */
  const read = () =>
    editor.document.map((b) => {
      if (b.type === "equation") return `⟦${(b.props as { tex: string }).tex}⟧`;
      return Array.isArray(b.content)
        ? (b.content as { type: string; text?: string; props?: { tex: string } }[]).map((c) => (c.type === "math" ? `⟨${c.props!.tex}⟩` : (c.text ?? "?"))).join("")
        : "";
    });
  return { editor, type, read };
}
const typed = (text: string) => {
  const e = open();
  e.type(text);
  return e.read().filter(Boolean);
};

describe("dollar signs", () => {
  it.each([
    ["inline maths", "the norm $x^2$ is", ["the norm ⟨x^2⟩ is"]],
    ["two in a line", "$a$ and $b$.", ["⟨a⟩ and ⟨b⟩."]],
    ["escaped dollars are text", "\\$5 and x\\$ ok", ["$5 and x$ ok"]],
    ["an escaped dollar never starts maths", "\\$5 then x$ y", ["$5 then x$ y"]],
    ["amounts with a space before the next one", "costs $5 and $10 today", ["costs $5 and $10 today"]],
    ["maths after a stray dollar", "costs $5 and $x$", ["costs $5 and ⟨x⟩"]],
    ["a dollar inside maths", "$a=\\$5$", ["⟨a=\\$5⟩"]],
    ["display maths", "$$\\int x$$", ["⟦\\int x⟧"]],
    ["display maths with spaces", "$$ x $$", ["⟦x⟧"]],
    ["display maths after words, and typing on", "so $$x$$next", ["so ", "⟦x⟧", "next"]],
    ["empty pairs stay", "$$$$", ["$$$$"]],
  ])("%s", (_name, input, out) => expect(typed(input)).toEqual(out));

  it("keeps the words after the cursor below an equation", () => {
    const e = open([p(" after"), p("end")], 0, "start");
    e.type("$$x$$");
    expect(e.read().slice(0, 3)).toEqual(["⟦x⟧", " after", "end"]);
  });

  it("leaves dollars already in the note alone", () => {
    const e = open([p("it cost $5 or x")]);
    e.type("$");
    expect(e.read()[0]).toBe("it cost $5 or x$");
  });

  it("leaves code alone", () => {
    const e = open([{ type: "codeBlock", content: "a" }]);
    e.type("$x$");
    expect(e.read()[0]).toBe("a$x$");
  });

  it("⌘Z gives back what was typed", () => {
    const e = open();
    e.type("$x$");
    e.editor.undo();
    expect(e.read()[0]).toBe("$x");
  });
});
