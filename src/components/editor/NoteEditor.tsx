"use client";

import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import "katex/dist/katex.min.css";

import { filterSuggestionItems, insertOrUpdateBlockForSlashMenu } from "@blocknote/core";
import { BlockNoteView } from "@blocknote/mantine";
import { getDefaultReactSlashMenuItems, SuggestionMenuController, useCreateBlockNote } from "@blocknote/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { saveNoteAction, searchLinkTargetsAction } from "@/app/actions";
import type { LinkTarget } from "@/lib/notes";
import { uploadFile } from "@/lib/upload-client";
import { linkMenuItems } from "./link-menu";
import { groupItems } from "./menu-groups";
import { ExistingPagesContext } from "./node-link";
import { toPlainText } from "./plain-text";
import { schema, type GaugeEditor } from "./schema";
import { useAutosave } from "./use-autosave";
import { useUnsavedGuard } from "./use-unsaved-guard";

type SaveState = "saved" | "unsaved" | "saving" | "error";

function insertLink(editor: GaugeEditor, t: LinkTarget) {
  const text = t.heading || t.nodeTitle;
  editor.insertInlineContent([
    { type: "nodeLink", props: { targetId: t.nodeId, targetBlockId: t.blockId, label: text }, content: text },
    " ",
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
      subtext: "Show a PDF inside the page",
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
}: {
  noteId: string;
  nodeId: string;
  initialContent: unknown[];
  existingIds: string[];
}) {
  // Pages known to exist: those linked when the page loaded, plus any linked since via [[.
  const [linked, setLinked] = useState<string[]>([]);
  const existing = useMemo(() => new Set([...existingIds, ...linked]), [existingIds, linked]);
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

  const save = useCallback(
    async (blocks: unknown[]) => {
      setState("saving");
      const res = await saveNoteAction(noteId, blocks, toPlainText(blocks as never));
      setState(res.ok ? "saved" : "error");
    },
    [noteId],
  );
  useAutosave(doc, save, 1000);
  useUnsavedGuard(state !== "saved");

  return (
    <div className="relative">
      <span className="absolute -top-6 right-0 text-xs text-neutral-400" aria-live="polite">
        {state === "saving" ? "Saving…" : state === "unsaved" ? "Unsaved changes" : state === "error" ? "Not saved — retrying on next edit" : "Saved"}
      </span>
      <ExistingPagesContext.Provider value={existing}>
      <BlockNoteView editor={editor} slashMenu={false} theme="light" onChange={() => {
          setState("unsaved");
          setDoc(editor.document as unknown[]);
        }}>
        <SuggestionMenuController
          triggerCharacter="/"
          getItems={async (query) =>
            filterSuggestionItems(groupItems([...getDefaultReactSlashMenuItems(editor), ...mathItems(editor)]), query)
          }
        />
        <SuggestionMenuController
          triggerCharacter="[["
          getItems={async (query) => {
            const res = await searchLinkTargetsAction(query, nodeId);
            return res.ok
              ? linkMenuItems(res.data, (t) => {
                  setLinked((prev) => [...prev, t.nodeId]);
                  insertLink(editor, t);
                })
              : [];
          }}
        />
      </BlockNoteView>
      </ExistingPagesContext.Provider>
    </div>
  );
}
