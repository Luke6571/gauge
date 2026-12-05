"use client";

import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import "katex/dist/katex.min.css";

import { filterSuggestionItems, insertOrUpdateBlockForSlashMenu } from "@blocknote/core";
import { BlockNoteView } from "@blocknote/mantine";
import { FormattingToolbarController, getDefaultReactSlashMenuItems, SuggestionMenuController, useCreateBlockNote } from "@blocknote/react";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createForInteractAction, rejectLinkAction, saveNoteAction, searchHadronsAction, searchLinkTargetsAction } from "@/app/actions";
import { TREE_CHANGED } from "../Sidebar";
import { INTERACTIONS_CHANGED } from "../Interactions";
import type { LinkTarget } from "@/lib/notes";
import { PAGE_CHANGED } from "@/lib/page-changed";
import { uploadFile } from "@/lib/upload-client";
import { InteractPicker, type CreateRequest, type Here } from "./link-picker";
import { GaugeFormattingToolbar, type SelectionForLink } from "./link-toolbar";
import { groupItems } from "./menu-groups";
import { ExistingPagesContext } from "./node-link";
import { toPlainText } from "./plain-text";
import { schema, type GaugeEditor } from "./schema";
import { findSuggestionRange, setSuggestions, suggestionsPlugin, type OpenSuggestion, type PendingSuggestion } from "./suggestions";
import { useAutosave } from "./use-autosave";
import { useUnsavedGuard } from "./use-unsaved-guard";

type SaveState = "saved" | "unsaved" | "saving" | "error" | "conflict";

/** Turn the selected words into a link to `t`, keeping the user's own wording. */
function linkSelection(editor: GaugeEditor, sel: SelectionForLink, t: LinkTarget) {
  editor._tiptapEditor.chain().focus().setTextSelection({ from: sel.from, to: sel.to }).run();
  editor.insertInlineContent([
    { type: "nodeLink", props: { targetId: t.nodeId, targetBlockId: t.blockId, label: t.heading || t.nodeTitle }, content: sel.text },
  ]);
}

/** Scroll to `#<blockId>` (from a section link) once the document is on screen, and flash it. */
function useScrollToHash() {
  useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id) return;
    const t = setTimeout(() => {
      const el = document.querySelector(`[data-id="${CSS.escape(id)}"]`);
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("gauge-flash");
      setTimeout(() => el.classList.remove("gauge-flash"), 2000);
    }, 300);
    return () => clearTimeout(t);
  }, []);
}

function mathItems(editor: GaugeEditor) {
  return [
    {
      title: "PDF",
      subtext: "Show a PDF right here",
      aliases: ["pdf", "slides", "lecture"],
      group: "Media",
      onItemClick: () => insertOrUpdateBlockForSlashMenu(editor, { type: "pdf" }),
    },
    {
      title: "Equation",
      subtext: "Display LaTeX ($$…$$)",
      aliases: ["latex", "math", "$$", "formula"],
      group: "Math",
      onItemClick: () => insertOrUpdateBlockForSlashMenu(editor, { type: "equation" }),
    },
    {
      title: "Inline math",
      subtext: "LaTeX inside the line ($…$)",
      aliases: ["$", "inline latex"],
      group: "Math",
      onItemClick: () => {
        const tex = window.prompt("Inline LaTeX", "");
        if (tex) editor.insertInlineContent([{ type: "math", props: { tex } }, " "]);
      },
    },
  ];
}

export function NoteEditor({
  noteId,
  nodeId,
  initialContent,
  existingIds,
  suggestions = [],
  updatedAt,
  here,
}: {
  here: Here;
  updatedAt?: string;
  noteId: string;
  nodeId: string;
  initialContent: unknown[];
  existingIds: string[];
  suggestions?: PendingSuggestion[];
}) {
  // Pages known to exist: those linked when the page loaded, plus any linked since ("Link to page").
  const [linked, setLinked] = useState<string[]>([]);
  const existing = useMemo(() => new Set([...existingIds, ...linked]), [existingIds, linked]);
  const [linking, setLinking] = useState<SelectionForLink | null>(null);
  useEffect(() => {
    if (!linking) return;
    const close = () => setLinking(null);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [linking]);
  const search = useCallback(
    async (q: string) => {
      const res = await searchLinkTargetsAction(q, nodeId);
      return res.ok ? res.data : [];
    },
    [nodeId],
  );
  const searchHadrons = useCallback(async (q: string) => {
    const res = await searchHadronsAction(q);
    return res.ok ? res.data : [];
  }, []);
  const createTarget = useCallback(
    async (req: CreateRequest) => {
      const res = await createForInteractAction(here, req);
      if (!res.ok) throw new Error(res.error);
      window.dispatchEvent(new Event(TREE_CHANGED));
      return res.data;
    },
    [here],
  );
  useScrollToHash();
  const [doc, setDoc] = useState<unknown[]>(initialContent);
  const [state, setState] = useState<SaveState>("saved");

  const editor = useCreateBlockNote({
    schema,
    initialContent: initialContent.length ? (initialContent as never) : undefined,
    uploadFile: async (file: File) => {
      const stored = await uploadFile(file, { noteId, nodeId });
      return `/api/files/${stored.id}`;
    },
  });

  // Saves run one at a time and carry the version this editor last saw, so a page changed elsewhere
  // (another tab, or a link accepted on Review) is never silently overwritten.
  const version = useRef(updatedAt);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const save = useCallback(
    (blocks: unknown[]) => {
      queue.current = queue.current.then(async () => {
        setState((s) => (s === "conflict" ? s : "saving"));
        const res = await saveNoteAction(noteId, blocks, toPlainText(blocks as never), version.current);
        if (res.ok) {
          version.current = res.data.updatedAt;
          setState("saved");
          window.dispatchEvent(new CustomEvent(INTERACTIONS_CHANGED, { detail: nodeId }));
        } else setState(res.error === PAGE_CHANGED ? "conflict" : "error");
      });
    },
    [noteId, nodeId],
  );
  useAutosave(doc, save, 1000);

  // Claude's link suggestions: dotted highlights in the text; click one to accept or reject it.
  const [pending, setPending] = useState<PendingSuggestion[]>(suggestions);
  const [open, setOpen] = useState<OpenSuggestion | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const add = () => {
      editor._tiptapEditor.registerPlugin(suggestionsPlugin(setOpen));
      setReady(true);
    };
    if (editor.domElement) add();
    else return editor.onMount(add);
  }, [editor]);
  useEffect(() => {
    if (ready) setSuggestions(editor.prosemirrorView, pending);
  }, [editor, ready, pending]);
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(null);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const acceptSuggestion = (o: OpenSuggestion) => {
    const s = o.suggestion;
    // Look the words up again: typing since the popup opened moves them.
    const range = findSuggestionRange(editor.prosemirrorView.state, s.id);
    setOpen(null);
    if (!range) return;
    const text = editor.prosemirrorView.state.doc.textBetween(range.from, range.to);
    setLinked((prev) => [...prev, s.targetId]);
    linkSelection(editor, { ...range, text, top: o.top, left: o.left }, {
      nodeId: s.targetId,
      blockId: s.targetBlockId,
      nodeTitle: s.targetTitle,
      heading: "",
      level: "concept",
    });
    // Saving the page (autosave) turns the suggested link into an approved one.
    setPending((prev) => prev.filter((p) => p.id !== s.id));
    setOpen(null);
  };
  const rejectSuggestion = async (o: OpenSuggestion) => {
    setPending((prev) => prev.filter((p) => p.id !== o.suggestion.id));
    setOpen(null);
    const res = await rejectLinkAction(o.suggestion.id);
    if (!res.ok) setPending((prev) => [...prev, o.suggestion]);
  };
  useUnsavedGuard(state !== "saved");

  return (
    <div className="relative">
      <span className="absolute -top-6 right-0 text-xs text-neutral-400" aria-live="polite">
        {state === "conflict" ? (
          <span className="text-amber-700">
            {PAGE_CHANGED}{" "}
            <button className="underline" onClick={() => window.location.reload()}>
              Reload
            </button>
          </span>
        ) : state === "saving" ? "Saving…" : state === "unsaved" ? "Unsaved changes" : state === "error" ? "Not saved — retrying on next edit" : "Saved"}
      </span>
      <ExistingPagesContext.Provider value={existing}>
      <BlockNoteView editor={editor} slashMenu={false} formattingToolbar={false} theme="light" onChange={() => {
          setState((st) => (st === "conflict" ? st : "unsaved"));
          setDoc(editor.document as unknown[]);
        }}>
        <SuggestionMenuController
          triggerCharacter="/"
          getItems={async (query) =>
            filterSuggestionItems(groupItems([...getDefaultReactSlashMenuItems(editor), ...mathItems(editor)]), query)
          }
        />
        <FormattingToolbarController formattingToolbar={() => <GaugeFormattingToolbar onLink={setLinking} />} />
      </BlockNoteView>
      </ExistingPagesContext.Provider>
      {linking &&
        createPortal(
          <InteractPicker
            initialQuery={linking.text}
            here={here}
            search={search}
            searchHadrons={searchHadrons}
            create={createTarget}
            style={{ position: "fixed", top: linking.top, left: linking.left }}
            onClose={() => setLinking(null)}
            onPick={(t) => {
              setLinked((prev) => [...prev, t.nodeId]);
              linkSelection(editor, linking, t);
              setLinking(null);
            }}
          />,
          document.body,
        )}
      {open &&
        createPortal(
          <div
            role="dialog"
            aria-label="Suggested link"
            className="z-50 w-72 rounded-lg border border-neutral-200 bg-white p-3 text-sm shadow-lg"
            style={{ position: "fixed", top: open.top, left: open.left }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <p className="font-medium">Link to {open.suggestion.targetTitle}</p>
            {open.suggestion.rationale && <p className="mt-1 text-neutral-500">{open.suggestion.rationale}</p>}
            <div className="mt-3 flex gap-2">
              <button className="rounded bg-violet-600 px-3 py-1 text-white" onClick={() => acceptSuggestion(open)}>
                ✓ Accept
              </button>
              <button className="rounded border border-neutral-300 px-3 py-1" onClick={() => rejectSuggestion(open)}>
                ✕ Reject
              </button>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
