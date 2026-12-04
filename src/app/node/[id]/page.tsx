import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { NoteEditor, PdfViewer } from "@/components/client-only";
import { FileUpload } from "@/components/FileUpload";
import {
  AddNodeForm,
  AddNoteButton,
  DeleteFileButton,
  DeleteNodeButton,
  DeleteNoteButton,
  NodeTitle,
} from "@/components/NodeControls";
import { formatBytes } from "@/components/storage-rows";
import { requireOwner } from "@/lib/auth";
import { childLevel, getNodeWithAncestors, listChildren } from "@/lib/nodes";
import { existingTargetIds } from "@/lib/links";
import { getNotes } from "@/lib/notes";
import type { StoredFile } from "@/lib/types";

async function NodeView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireOwner();
  const found = await getNodeWithAncestors(supabase, id).catch(() => null);
  if (!found) notFound();
  const { node, ancestors } = found;
  const next = childLevel(node.level);
  const [children, notes, filesRes] = await Promise.all([
    next ? listChildren(supabase, id) : Promise.resolve([]),
    getNotes(supabase, id),
    supabase.from("files").select("*").eq("node_id", id).is("note_id", null).order("created_at"),
  ]);
  const files = (filesRes.data ?? []) as StoredFile[];
  const existingIds = await existingTargetIds(supabase, notes.flatMap((n) => n.content));

  return (
    <main className="mx-auto max-w-4xl space-y-8 p-6">
      <nav className="text-sm text-neutral-500" aria-label="Breadcrumb">
        <Link href="/">Fields</Link>
        {ancestors.map((a) => (
          <span key={a.id}>
            {" / "}
            <Link href={`/node/${a.id}`}>{a.title}</Link>
          </span>
        ))}
      </nav>

      <header className="space-y-1">
        <span className="text-xs uppercase tracking-wide text-neutral-400">{node.level}</span>
        <NodeTitle id={node.id} title={node.title} />
        <DeleteNodeButton id={node.id} parentId={node.parent_id} />
      </header>

      {next && (
        <section className="space-y-3">
          <h2 className="font-medium capitalize">{next}s</h2>
          <AddNodeForm parentId={node.id} levelLabel={next} />
          <ul className="flex flex-wrap gap-2">
            {children.map((c) => (
              <li key={c.id}>
                <Link href={`/node/${c.id}`} className="block rounded border px-3 py-1 hover:bg-neutral-50">
                  {c.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-medium">Notes</h2>
          <AddNoteButton nodeId={node.id} />
        </div>
        {notes.map((n) => (
          <article key={n.id} className="rounded border p-4 pt-8">
            <NoteEditor noteId={n.id} nodeId={node.id} initialContent={n.content} existingIds={existingIds} />
            <div className="mt-2 text-right">
              <DeleteNoteButton id={n.id} nodeId={node.id} />
            </div>
          </article>
        ))}
      </section>

      <section className="space-y-4">
        <h2 className="font-medium">Files</h2>
        <FileUpload nodeId={node.id} />
        {files.map((f) => (
          <div key={f.id} className="space-y-2">
            <div className="flex items-center gap-3 text-sm">
              <a href={`/api/files/${f.id}`} target="_blank" rel="noreferrer" className="underline">
                {f.original_name}
              </a>
              <span className="text-neutral-400">{formatBytes(f.size)} · {f.bucket.toUpperCase()}</span>
              <DeleteFileButton id={f.id} />
            </div>
            {f.mime === "application/pdf" ? (
              <PdfViewer fileId={f.id} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={`/api/files/${f.id}`} alt={f.original_name} className="max-h-96 rounded border" />
            )}
          </div>
        ))}
      </section>
    </main>
  );
}

export default function NodePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<p className="p-6 text-neutral-400">Loading…</p>}>
      <NodeView params={params} />
    </Suspense>
  );
}
