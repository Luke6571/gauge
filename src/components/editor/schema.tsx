"use client";

import { BlockNoteSchema, defaultBlockSpecs, defaultInlineContentSpecs } from "@blocknote/core";
import { createReactBlockSpec, createReactInlineContentSpec } from "@blocknote/react";
import { useState } from "react";
import { MathView } from "./math";

/** Inline math: $…$ inside a paragraph. Click to edit its LaTeX. */
const InlineMath = createReactInlineContentSpec(
  { type: "math", propSchema: { tex: { default: "" } }, content: "none" },
  {
    render: ({ inlineContent, updateInlineContent }) => (
      <span
        className="cursor-pointer rounded px-0.5 hover:bg-neutral-100"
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

export const schema = BlockNoteSchema.create({
  blockSpecs: { ...defaultBlockSpecs, equation: Equation() },
  inlineContentSpecs: { ...defaultInlineContentSpecs, math: InlineMath },
});

export type GaugeEditor = typeof schema.BlockNoteEditor;
