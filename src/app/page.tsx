import { AppShell } from "@/components/AppShell";
import { AddNodeForm } from "@/components/NodeControls";

export default function Home() {
  return (
    <AppShell>
      <main className="mx-auto max-w-2xl space-y-4 px-12 py-16">
        <h1 className="text-2xl font-semibold">Your knowledge</h1>
        <p className="text-neutral-500">
          Pick a page on the left, or start a new broad subject (a <em>field</em>) such as “Physics”. Inside each page, type
          <code className="mx-1 rounded bg-neutral-100 px-1">[[</code>to link a phrase to another page, and drop PDFs or images
          straight into the text.
        </p>
        <AddNodeForm parentId={null} levelLabel="field" />
      </main>
    </AppShell>
  );
}
