"use client";

import { createReactBlockSpec } from "@blocknote/react";
import { useState } from "react";
import { PdfViewer } from "@/components/client-only";

const FILE_ID = /\/api\/files\/([0-9a-f-]{36})/;

/** A PDF shown inline in the page. Dropping/pasting a PDF creates this block (see schema order). */
export const PdfBlock = createReactBlockSpec(
  { type: "pdf", propSchema: { url: { default: "" }, name: { default: "" } }, content: "none" },
  {
    meta: { fileBlockAccept: ["application/pdf", ".pdf"] },
    render: ({ block, editor }) => {
      const fileId = block.props.url.match(FILE_ID)?.[1];
      if (!fileId) return <PdfPicker onPick={async (file) => {
        const url = await editor.uploadFile?.(file, block.id);
        if (typeof url === "string") editor.updateBlock(block, { props: { url, name: file.name } });
      }} />;
      return (
        <div className="w-full" contentEditable={false}>
          <div className="mb-1 flex items-center gap-3 text-sm text-[var(--muted)]">
            <span>📄 {block.props.name || "PDF"}</span>
            <a href={block.props.url} target="_blank" rel="noreferrer" className="underline">
              Open
            </a>
          </div>
          <PdfViewer fileId={fileId} />
        </div>
      );
    },
  },
);

function PdfPicker({ onPick }: { onPick: (file: File) => Promise<void> }) {
  const [state, setState] = useState<"idle" | "uploading" | "error">("idle");
  return (
    <label className="block w-full cursor-pointer rounded border-2 border-dashed p-4 text-sm text-[var(--muted)]" contentEditable={false}>
      {state === "uploading" ? "Uploading…" : state === "error" ? "Upload failed — click to try again" : "Click to add a PDF"}
      <input
        type="file"
        accept="application/pdf"
        className="hidden"
        data-testid="pdf-block-input"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          setState("uploading");
          try {
            await onPick(file);
            setState("idle");
          } catch {
            setState("error");
          }
        }}
      />
    </label>
  );
}
