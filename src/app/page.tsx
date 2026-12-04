import Link from "next/link";
import { Suspense } from "react";
import { AddNodeForm } from "@/components/NodeControls";
import { requireOwner } from "@/lib/auth";
import { listChildren } from "@/lib/nodes";

async function Fields() {
  const { supabase } = await requireOwner();
  const fields = await listChildren(supabase, null);
  if (!fields.length) return <p className="text-neutral-500">No fields yet. Start with a broad subject like “Physics”.</p>;
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {fields.map((f) => (
        <li key={f.id}>
          <Link href={`/node/${f.id}`} className="block rounded border p-4 hover:bg-neutral-50">
            {f.title}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function Home() {
  return (
    <main className="mx-auto max-w-4xl space-y-6 p-6">
      <h1 className="text-2xl font-semibold">Fields</h1>
      <AddNodeForm parentId={null} levelLabel="field" />
      <Suspense fallback={<p className="text-neutral-400">Loading…</p>}>
        <Fields />
      </Suspense>
    </main>
  );
}
