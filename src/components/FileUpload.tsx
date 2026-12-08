"use client";

import { useRouter } from "next/navigation";
import { useState, type DragEvent } from "react";
import { uploadFile } from "@/lib/upload-client";

/** Drag-and-drop or pick files; each goes straight to cloud storage with a progress bar. */
export function FileUpload({ nodeId }: { nodeId: string }) {
  const router = useRouter();
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);

  async function handle(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    for (const file of Array.from(files)) {
      try {
        setProgress(0);
        await uploadFile(file, { nodeId, onProgress: setProgress });
      } catch (e) {
        setError(`${file.name}: ${e instanceof Error ? e.message : "upload failed"}`);
      }
    }
    setProgress(null);
    router.refresh();
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    void handle(e.dataTransfer.files);
  };

  return (
    <div
      onDragOver={(e) => (e.preventDefault(), setOver(true))}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={`rounded border-2 border-dashed p-4 text-sm ${over ? "border-blue-500 bg-[var(--chip)]" : "border-[var(--border)]"}`}
    >
      <label className="cursor-pointer">
        <span className="underline">Upload PDFs or images</span> or drop them here (max 200 MB each)
        <input
          data-testid="file-input"
          type="file"
          multiple
          accept="application/pdf,image/*"
          className="hidden"
          onChange={(e) => void handle(e.target.files)}
        />
      </label>
      {progress !== null && (
        <div className="mt-2 h-2 w-full rounded bg-[var(--chip)]">
          <div className="h-2 rounded bg-[var(--accent)]" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-[var(--bad)]">{error}</p>}
    </div>
  );
}
