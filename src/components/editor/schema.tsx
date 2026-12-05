"use client";

import { BlockNoteSchema, createStyleSpecFromTipTapMark, defaultBlockSpecs, defaultInlineContentSpecs, defaultStyleSpecs } from "@blocknote/core";
import { createReactBlockSpec, createReactInlineContentSpec } from "@blocknote/react";
import { useState } from "react";
import { PdfBlock } from "./file-blocks";
import { MathView } from "./math";
import { NodeLink } from "./node-link";
import { ParticlePage } from "./particle-page";

/** Inline math: $…$ inside a paragraph. Click to edit its LaTeX. */
const InlineMath = createReactInlineContentSpec(
  { type: "math", propSchema: { tex: { default: "" } }, content: "none" },
  {
    render: ({ inlineContent, updateInlineContent }) => (
      <span
        className="cursor-pointer rounded px-0.5 hover:bg-[var(--chip)]"
        onClick={() => {
          const tex = window.prompt("Inline LaTeX", inlineContent.props.tex);
          if (tex !== null) updateInlineContent({ type: "math", props: { tex } });
        }}
      >
        <MathView tex={inlineContent.props.tex} />
      </span>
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
          className="w-full rounded border p-2 font-mono text-sm"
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
  blockSpecs: { pdf: PdfBlock(), ...defaultBlockSpecs, equation: Equation(), particlePage: ParticlePage() },
  inlineContentSpecs: { ...defaultInlineContentSpecs, math: InlineMath, nodeLink: NodeLink },
  styleSpecs: { ...defaultStyleSpecs, code: Code },
});

export type GaugeEditor = typeof schema.BlockNoteEditor;
