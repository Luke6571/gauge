"use client";

import { BlockNoteSchema, createStyleSpecFromTipTapMark, defaultBlockSpecs, defaultInlineContentSpecs, defaultStyleSpecs } from "@blocknote/core";
import { createReactBlockSpec, createReactInlineContentSpec } from "@blocknote/react";
import { TextSelection } from "@tiptap/pm/state";
import { useEffect, useRef, useState } from "react";
import { MathBox } from "./math-box";
import { PdfBlock } from "./file-blocks";
import { MathView } from "./math";
import { LatticeBlock } from "./lattice/lattice";
import { NodeLink } from "./node-link";
import { ParticlePage } from "./particle-page";
import { TabBlock, TabsBlock } from "./tabs";

type PmView = NonNullable<GaugeEditor["prosemirrorView"]>;

/** Where this inline equation is in the document: the math node whose DOM holds `el`. */
function mathPos(view: PmView, el: HTMLElement): number | null {
  let found: number | null = null;
  view.state.doc.descendants((node, pos) => {
    if (found !== null) return false;
    if (node.type.name === "math" && view.nodeDOM(pos)?.contains(el)) found = pos;
  });
  return found;
}

/** Back to writing, with the cursor just after the equation (or where it was, if it was removed). */
function cursorAt(view: PmView, pos: number) {
  view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(Math.min(pos, view.state.doc.content.size)))));
  view.focus();
}

function InlineMathView({ tex, editor, update }: { tex: string; editor: GaugeEditor; update: (tex: string) => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  // A new (empty) equation opens its box at once.
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  useEffect(() => {
    if (tex === "" && ref.current) setAnchor(ref.current.getBoundingClientRect());
  }, [tex]);

  const close = (next: string | null) => {
    setAnchor(null);
    const view = editor.prosemirrorView;
    const el = ref.current;
    const pos = view && el ? mathPos(view, el) : null;
    if (!view || pos === null) return;
    if (next === null ? tex === "" : next === "") {
      view.dispatch(view.state.tr.delete(pos, pos + 1));
      cursorAt(view, pos);
      return;
    }
    if (next !== null && next !== tex) update(next);
    // After an update the node is replaced at the same place; put the cursor after it.
    requestAnimationFrame(() => cursorAt(view, pos + 1));
  };

  return (
    <span
      ref={ref}
      className="cursor-pointer rounded px-0.5 hover:bg-[var(--chip)]"
      onClick={() => ref.current && setAnchor(ref.current.getBoundingClientRect())}
    >
      {tex ? <MathView tex={tex} /> : <span className="text-[var(--muted)]">New equation</span>}
      {anchor && <MathBox tex={tex} anchor={anchor} onSave={(t) => close(t)} onCancel={() => close(null)} />}
    </span>
  );
}

/** Inline math inside a paragraph. Click to edit its LaTeX in a small box with a live preview. */
const InlineMath = createReactInlineContentSpec(
  { type: "math", propSchema: { tex: { default: "" } }, content: "none" },
  {
    render: ({ inlineContent, updateInlineContent, editor }) => (
      <InlineMathView
        tex={inlineContent.props.tex}
        editor={editor as unknown as GaugeEditor}
        update={(tex) => updateInlineContent({ type: "math", props: { tex } })}
      />
    ),
  },
);

function EquationEditor({ tex, onChange }: { tex: string; onChange: (tex: string) => void }) {
  const [editing, setEditing] = useState(tex === "");
  const [draft, setDraft] = useState(tex);
  return (
    <div className="w-full" contentEditable={false}>
      {editing ? (
        <textarea
          autoFocus
          className="w-full rounded-md border border-[var(--border)] bg-[var(--chip)] p-2 font-mono text-sm text-[var(--ink)] caret-[var(--accent)] outline-none focus:border-[var(--accent)]"
          rows={Math.max(2, draft.split("\n").length)}
          value={draft}
          placeholder="LaTeX, e.g. \int_0^\infty e^{-x^2}\,dx"
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            onChange(draft);
            setEditing(false);
          }}
        />
      ) : null}
      <div onClick={() => setEditing(true)} className="cursor-pointer">
        <MathView tex={editing ? draft : tex} display />
      </div>
    </div>
  );
}

/** Display equation block: $$…$$. */
const Equation = createReactBlockSpec(
  { type: "equation", propSchema: { tex: { default: "" } }, content: "none" },
  {
    render: ({ block, editor }) => (
      <EquationEditor tex={block.props.tex} onChange={(tex) => editor.updateBlock(block, { props: { tex } })} />
    ),
  },
);

/** Inline code is made only with the toolbar button: typing or pasting backticks stays plain text. */
const Code = createStyleSpecFromTipTapMark(
  defaultStyleSpecs.code.implementation.mark.extend({ addInputRules: () => [], addPasteRules: () => [] }),
  "boolean",
);

// `pdf` must come before the default `file` block: on drop/paste BlockNote uses the first block whose
// fileBlockAccept matches the file.
export const schema = BlockNoteSchema.create({
  blockSpecs: { pdf: PdfBlock(), ...defaultBlockSpecs, equation: Equation(), particlePage: ParticlePage(), tabs: TabsBlock(), tab: TabBlock(), lattice: LatticeBlock() },
  inlineContentSpecs: { ...defaultInlineContentSpecs, math: InlineMath, nodeLink: NodeLink },
  styleSpecs: { ...defaultStyleSpecs, code: Code },
});

export type GaugeEditor = typeof schema.BlockNoteEditor;
