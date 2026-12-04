import { AppShell } from "@/components/AppShell";
import { AddNodeForm } from "@/components/NodeControls";

export default function Home() {
  return (
    <AppShell>
      <main className="mx-auto max-w-2xl space-y-4 px-12 py-16">
        <h1 className="text-2xl font-semibold">Your knowledge</h1>
        <p className="text-neutral-500">
          Pick a particle on the left, or start a new broad subject (a <em>field</em>) such as “Physics”. Inside a particle, select
          some words and choose <strong>↗ Link</strong> to link them to another particle, and drop PDFs or images straight into the text.
        </p>
        <AddNodeForm parentId={null} levelLabel="field" />
      </main>
    </AppShell>
  );
}
