"use client";

import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import "katex/dist/katex.min.css";

import { filterSuggestionItems, insertOrUpdateBlockForSlashMenu } from "@blocknote/core";
import { BlockNoteView } from "@blocknote/mantine";
import { getDefaultReactSlashMenuItems, SuggestionMenuController, useCreateBlockNote } from "@blocknote/react";
import { useCallback, useState } from "react";
import { saveNoteAction } from "@/app/actions";
import { uploadFile } from "@/lib/upload-client";
import { toPlainText } from "./plain-text";
import { schema, type GaugeEditor } from "./schema";
import { useAutosave } from "./use-autosave";
import { useUnsavedGuard } from "./use-unsaved-guard";

type SaveState = "saved" | "unsaved" | "saving" | "error";

function mathItems(editor: GaugeEditor) {
  return [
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

export function NoteEditor({ noteId, nodeId, initialContent }: { noteId: string; nodeId: string; initialContent: unknown[] }) {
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
      <BlockNoteView editor={editor} slashMenu={false} theme="light" onChange={() => {
          setState("unsaved");
          setDoc(editor.document as unknown[]);
        }}>
        <SuggestionMenuController
          triggerCharacter="/"
          getItems={async (query) =>
            filterSuggestionItems([...getDefaultReactSlashMenuItems(editor), ...mathItems(editor)], query)
          }
        />
      </BlockNoteView>
    </div>
  );
}
