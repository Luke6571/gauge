"use client";

import { createReactBlockSpec, useEditorChange } from "@blocknote/react";
import { Extension } from "@tiptap/core";
import type { EditorState } from "@tiptap/pm/state";
import { useEffect, useReducer, useState } from "react";

export const TAB_CHANGED = "gauge:tab-changed";
const KEY = (id: string) => `gauge:tab:${id}`;

/** Which tab of a tabs block is open: kept in this browser, never in the note (switching is not an edit). */
export function openTabOf(tabsId: string, count: number): number {
  if (typeof window === "undefined") return 0;
  const n = Number(window.localStorage.getItem(KEY(tabsId)) ?? 0);
  return Number.isInteger(n) && n >= 0 ? Math.min(n, Math.max(0, count - 1)) : 0;
}

type TabChild = { id: string; type: string; props: { title?: string }; children?: unknown[] };
type Ed = {
  updateBlock: (b: string, u: { props: { title: string } }) => void;
  insertBlocks: (blocks: unknown[], ref: string, where: "before" | "after") => void;
  removeBlocks: (ids: string[]) => void;
  setTextCursorPosition: (id: string, where?: "start" | "end") => void;
  getBlock: (id: string) => { id: string; children: TabChild[] } | undefined;
};

/** Whether a tab holds anything beyond empty paragraphs (deleting it then asks first). */
export function tabHasContent(children: unknown[]): boolean {
  return (children as { type?: string; content?: unknown; children?: unknown[] }[]).some(
    (c) => c.type !== "paragraph" || (Array.isArray(c.content) && c.content.length > 0) || tabHasContent(c.children ?? []),
  );
}

function TabsBar({ block: given, editor }: { block: { id: string; children: TabChild[] }; editor: Ed }) {
  // A tab renamed, added or removed changes this block's children, not the block itself: follow every edit.
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  useEditorChange(redraw, editor as never);
  const block = editor.getBlock(given.id) ?? given;
  const tabs = block.children.filter((c) => c.type === "tab");
  const [open, setOpen] = useState(() => openTabOf(block.id, tabs.length));
  const [renaming, setRenaming] = useState<string | null>(null);
  const at = Math.min(open, Math.max(0, tabs.length - 1));

  const choose = (i: number) => {
    setOpen(i);
    window.localStorage.setItem(KEY(block.id), String(i));
    window.dispatchEvent(new CustomEvent(TAB_CHANGED));
  };
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(TAB_CHANGED));
  }, [at, tabs.length]);

  const add = () => {
    const id = crypto.randomUUID();
    const last = tabs[tabs.length - 1];
    editor.insertBlocks([{ id, type: "tab", props: { title: "New tab" }, children: [{ type: "paragraph" }] }], last.id, "after");
    choose(tabs.length);
    setRenaming(id);
  };
  const remove = (t: TabChild, i: number) => {
    if (tabHasContent(t.children ?? []) && !window.confirm(`Delete tab “${t.props.title ?? ""}” and its contents?`)) return;
    if (tabs.length === 1) editor.removeBlocks([block.id]);
    else {
      editor.removeBlocks([t.id]);
      if (at >= i && at > 0) choose(at - 1);
    }
  };

  return (
    <div className="w-full" contentEditable={false}>
      {/* Only the open tab's blocks show; the others stay in the note. */}
      <style>{`.bn-block-outer[data-id="${block.id}"] > .bn-block > .bn-block-group > .bn-block-outer:not(:nth-child(${at + 1})) { display: none; }`}</style>
      <div role="tablist" aria-label="Tabs" className="flex items-end gap-1 border-b border-[var(--border)]">
        {tabs.map((t, i) => (
          <div key={t.id} className="group relative flex items-center">
            {renaming === t.id ? (
              <RenameBox
                title={t.props.title ?? ""}
                onDone={(title) => {
                  setRenaming(null);
                  if (title !== null && title.trim() && title.trim() !== t.props.title) editor.updateBlock(t.id, { props: { title: title.trim() } });
                }}
              />
            ) : (
              <button
                type="button"
                role="tab"
                aria-selected={i === at}
                onClick={() => choose(i)}
                onDoubleClick={() => setRenaming(t.id)}
                className={`-mb-px border-b-2 px-3 py-1.5 text-sm ${i === at ? "border-[var(--ink)] font-medium text-[var(--ink)]" : "border-transparent text-[var(--muted)] hover:text-[var(--ink)]"}`}
              >
                {t.props.title || "Untitled"}
              </button>
            )}
            <button
              type="button"
              aria-label={`Delete tab ${t.props.title ?? ""}`}
              onClick={() => remove(t, i)}
              className="invisible -ml-1 mr-1 rounded px-1 text-xs text-[var(--muted)] hover:bg-[var(--chip)] hover:text-[var(--ink)] group-hover:visible"
            >
              ×
            </button>
          </div>
        ))}
        <button type="button" aria-label="Add tab" onClick={add} className="mb-1 rounded px-2 text-[var(--muted)] hover:bg-[var(--chip)] hover:text-[var(--ink)]">
          +
        </button>
      </div>
    </div>
  );
}

function RenameBox({ title, onDone }: { title: string; onDone: (title: string | null) => void }) {
  const [draft, setDraft] = useState(title);
  return (
    <input
      autoFocus
      aria-label="Tab name"
      value={draft}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") onDone(draft);
        else if (e.key === "Escape") onDone(null);
      }}
      onBlur={() => onDone(draft)}
      className="mb-1 w-28 rounded border border-[var(--accent)] bg-[var(--chip)] px-2 py-0.5 text-sm text-[var(--ink)] outline-none"
    />
  );
}

/** A block with tabs, e.g. Definition / Example / Proof. Its children are `tab` blocks. */
export const TabsBlock = createReactBlockSpec(
  { type: "tabs", propSchema: {}, content: "none" },
  {
    render: ({ block, editor }) => <TabsBar block={block as never} editor={editor as unknown as Ed} />,
  },
);

/** One tab: its title is drawn by the tabs bar; its children are the tab's content. */
export const TabBlock = createReactBlockSpec(
  { type: "tab", propSchema: { title: { default: "Tab" } }, content: "none" },
  { render: () => <span className="gauge-tab-anchor" contentEditable={false} /> },
);

/** Whether the cursor's block sits directly inside a tab (its parent block is a `tab`). */
export function cursorInTab(state: EditorState): boolean {
  const $from = state.selection.$from;
  for (let d = $from.depth; d > 0; d--) {
    if ($from.node(d).type.name !== "blockContainer") continue;
    const parent = d >= 2 ? $from.node(d - 2) : null;
    return parent?.type.name === "blockContainer" && parent.firstChild?.type.name === "tab";
  }
  return false;
}

/** Shift-Tab would lift a line out of its tab (into another tab, out of sight): inside a tab it does nothing. */
export const TabsKeys = Extension.create({
  name: "gaugeTabsKeys",
  priority: 1000,
  addKeyboardShortcuts() {
    return { "Shift-Tab": ({ editor }) => cursorInTab(editor.state) };
  },
});
