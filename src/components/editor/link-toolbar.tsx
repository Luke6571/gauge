"use client";

import { BasicTextStyleButton, FormattingToolbar, getFormattingToolbarItems, useBlockNoteEditor, useComponentsContext, useEditorState } from "@blocknote/react";
import type { ReactElement } from "react";

export type SelectionForLink = { from: number; to: number; text: string; top: number; above: number; left: number };

/** Toolbar button: link the selected words to another page. */
function LinkToPageButton({ onLink }: { onLink: (sel: SelectionForLink) => void }) {
  const editor = useBlockNoteEditor();
  const Components = useComponentsContext()!;
  return (
    <Components.FormattingToolbar.Button
      className="bn-button gauge-interact"
      mainTooltip="Interact: point these words at a particle"
      onClick={() => {
        const { from, to } = editor.prosemirrorState.selection;
        const text = editor.getSelectedText();
        if (from === to || !text.trim()) return;
        const coords = editor.prosemirrorView!.coordsAtPos(to);
        const top = editor.prosemirrorView!.coordsAtPos(from).top;
        onLink({ from, to, text, top: coords.bottom + 8, above: top - 8, left: coords.left });
      }}
    >
      ↗ Interact
    </Components.FormattingToolbar.Button>
  );
}

/** BlockNote's usual items with an inline code button after strike-through. */
export function toolbarItems(): ReactElement[] {
  const items = getFormattingToolbarItems();
  const at = items.findIndex((i) => i.key === "strikeStyleButton");
  const code = <BasicTextStyleButton basicTextStyle="code" key="codeStyleButton" />;
  return [...items.slice(0, at + 1), code, ...items.slice(at + 1)];
}

/** BlockNote's usual formatting toolbar, inline code, and our Interact button. */
export function GaugeFormattingToolbar({ onLink }: { onLink: (sel: SelectionForLink) => void }) {
  const editor = useBlockNoteEditor();
  // A clicked equation opens its own box: there are no words to format.
  const equation = useEditorState({ editor, selector: ({ editor }) => (editor.prosemirrorState.selection as { node?: { type: { name: string } } }).node?.type.name === "equation" });
  if (equation) return null;
  return (
    <FormattingToolbar>
      {toolbarItems()}
      <LinkToPageButton key="linkToPage" onLink={onLink} />
    </FormattingToolbar>
  );
}
