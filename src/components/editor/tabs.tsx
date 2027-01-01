"use client";

import { createReactBlockSpec, useEditorChange } from "@blocknote/react";
import { Extension } from "@tiptap/core";
import { TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";
import { useCallback, useEffect, useReducer, useState } from "react";
import { PopItem, PopMenu } from "../PopMenu";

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

/** Whether a tab holds anything beyond empty paragraphs (deleting it then takes a second press). */
export function tabHasContent(children: unknown[]): boolean {
  return (children as { type?: string; content?: unknown; children?: unknown[] }[]).some(
    (c) => c.type !== "paragraph" || (Array.isArray(c.content) && c.content.length > 0) || tabHasContent(c.children ?? []),
  );
}

/** The name a new tab gets: "Tab 4" after three tabs, or the next number not in use. */
export function newTabTitle(titles: string[]): string {
  let n = titles.length + 1;
  while (titles.includes(`Tab ${n}`)) n++;
  return `Tab ${n}`;
}

function TabsBar({ block: given, editor }: { block: { id: string; children: TabChild[] }; editor: Ed }) {
  // A tab renamed, added or removed changes this block's children, not the block itself: follow every edit.
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  useEditorChange(redraw, editor as never);
  const block = editor.getBlock(given.id) ?? given;
  const tabs = block.children.filter((c) => c.type === "tab");
  const [open, setOpen] = useState(() => openTabOf(block.id, tabs.length));
  const [renaming, setRenaming] = useState<string | null>(null);
  // Right-clicking a tab offers to rename or delete it.
  const [menu, setMenu] = useState<{ id: string; anchor: DOMRect } | null>(null);
  // A tab with something in it is deleted on the second press.
  const [sure, setSure] = useState(false);
  const closeMenu = useCallback(() => {
    setMenu(null);
    setSure(false);
  }, []);
  const asked = tabs.findIndex((t) => t.id === menu?.id);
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
    editor.insertBlocks([{ id, type: "tab", props: { title: newTabTitle(tabs.map((t) => t.props.title ?? "")) }, children: [{ type: "paragraph" }] }], last.id, "after");
    choose(tabs.length);
    setRenaming(id);
  };
  const remove = (t: TabChild, i: number) => {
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
      <div role="tablist" aria-label="Tabs" className="-mx-2.5 flex flex-wrap items-center gap-1">
        {tabs.map((t, i) => (
          <div key={t.id} className="flex items-center">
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
                onContextMenu={(e) => {
                  e.preventDefault();
                  setMenu({ id: t.id, anchor: e.currentTarget.getBoundingClientRect() });
                }}
                title="Right-click to rename or delete"
                className={`h-8 max-w-60 truncate rounded-full px-2.5 text-[15px] transition-colors ${i === at ? "bg-[color-mix(in_srgb,var(--ink)_8%,transparent)] text-[var(--ink)]" : "text-[var(--muted)] hover:bg-[var(--chip)] hover:text-[var(--ink)]"}`}
              >
                {t.props.title || "Untitled"}
              </button>
            )}
          </div>
        ))}
        <button type="button" aria-label="Add tab" onClick={add} className="gauge-tab-add flex h-7 w-7 items-center justify-center rounded-full text-lg leading-none text-[var(--muted)] hover:bg-[var(--chip)] hover:text-[var(--ink)]">
          +
        </button>
      </div>
      {menu && asked >= 0 && (
        <PopMenu anchor={menu.anchor} label="Tab" width={152} onClose={closeMenu}>
          <PopItem
            label="Rename"
            onPick={() => {
              closeMenu();
              setRenaming(menu.id);
            }}
          />
          <PopItem
            label={sure ? "Sure? Delete" : "Delete"}
            danger
            onPick={() => {
              if (!sure && tabHasContent(tabs[asked].children ?? [])) return setSure(true);
              closeMenu();
              remove(tabs[asked], asked);
            }}
          />
        </PopMenu>
      )}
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
      className="h-8 w-32 rounded-full border border-[var(--accent)] bg-[var(--chip)] px-2.5 text-[15px] text-[var(--ink)] outline-none"
    />
  );
}

/** A block with tabs along its top. Its children are `tab` blocks. */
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

/** These end themselves on Enter (an empty list item becomes a line; code keeps its line breaks). */
const OWN_ENTER = /ListItem$|^codeBlock$/;

/** Enter on an empty line would lift it out of its tab: start another line in the tab instead. */
export function enterInTab(state: EditorState, dispatch: (tr: Transaction) => void): boolean {
  const { $from, empty } = state.selection;
  if (!empty || $from.parent.content.size > 0 || !$from.parent.isTextblock || OWN_ENTER.test($from.parent.type.name) || !cursorInTab(state)) return false;
  let d = $from.depth;
  while ($from.node(d).type.name !== "blockContainer") d--;
  const line = state.schema.nodes.blockContainer.createAndFill();
  if (!line) return false;
  const at = $from.after(d);
  const tr = state.tr.insert(at, line);
  dispatch(tr.setSelection(TextSelection.create(tr.doc, at + 2)).scrollIntoView());
  return true;
}

/** Shift-Tab would lift a line out of its tab (into another tab, out of sight): inside a tab it does nothing. */
export const TabsKeys = Extension.create({
  name: "gaugeTabsKeys",
  priority: 1000,
  addKeyboardShortcuts() {
    return {
      "Shift-Tab": ({ editor }) => cursorInTab(editor.state),
      Enter: ({ editor }) => enterInTab(editor.state, editor.view.dispatch),
    };
  },
});
