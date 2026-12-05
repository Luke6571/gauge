"use client";

import { FormattingToolbar, getFormattingToolbarItems, useBlockNoteEditor, useComponentsContext } from "@blocknote/react";

export type SelectionForLink = { from: number; to: number; text: string; top: number; left: number };

/** Toolbar button: link the selected words to another page. */
function LinkToPageButton({ onLink }: { onLink: (sel: SelectionForLink) => void }) {
  const editor = useBlockNoteEditor();
  const Components = useComponentsContext()!;
  return (
    <Components.FormattingToolbar.Button
      className="bn-button"
      label="Interact"
      mainTooltip="Interact: point these words at a particle"
      icon={<span className="px-1 text-xs font-semibold text-[var(--accent)]">↗ Interact</span>}
      onClick={() => {
        const { from, to } = editor.prosemirrorState.selection;
        const text = editor.getSelectedText();
        if (from === to || !text.trim()) return;
        const coords = editor.prosemirrorView!.coordsAtPos(to);
        onLink({ from, to, text, top: coords.bottom + 8, left: coords.left });
      }}
    />
  );
}

/** BlockNote's usual formatting toolbar plus our "Link to page" button. */
export function GaugeFormattingToolbar({ onLink }: { onLink: (sel: SelectionForLink) => void }) {
  return (
    <FormattingToolbar>
      {getFormattingToolbarItems()}
      <LinkToPageButton key="linkToPage" onLink={onLink} />
    </FormattingToolbar>
  );
}
