import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type CSSProperties } from "react";
import { NoteEditor } from "@/components/client-only";
import { FieldView } from "@/components/FieldView";
import { Interactions } from "@/components/Interactions";
import { listInteractions } from "@/lib/interactions";
import { DeleteNodeButton, NodeTitle } from "@/components/NodeControls";
import { byOrder, connectedFields, fieldContents, legacyFieldNote } from "@/lib/fields";
import { listPending } from "@/lib/ai/suggest";
import { requireMember } from "@/lib/auth";
import { existingTargets } from "@/lib/links";
import { neutrinosNeedingLines } from "@/lib/tidy";
import { PeekHost } from "@/components/NeutrinoPeek";
import { redirect } from "next/navigation";
import { getNodeWithAncestors, listChildren } from "@/lib/nodes";
import { KIND_LABEL, kindOf } from "@/lib/particles";
import { fieldColour as colourOf, readFont } from "@/lib/theme";
import { getPage } from "@/lib/notes";
import { exciteState, touchParticle } from "@/lib/halflife";
import { Excite } from "@/components/Excite";
import { PageMenu } from "@/components/PageMenu";

/** The fields in their order, which gives each its colour. */
async function fieldOrder(supabase: Awaited<ReturnType<typeof requireMember>>["supabase"]) {
  const { data } = await supabase.from("nodes").select("id, title, sort_order").eq("level", "field");
  return ((data ?? []) as { id: string; title: string; sort_order: number | null }[]).sort(byOrder);
}

/** A page's title is in its field's colour, in either theme. */
const fieldInk = (colour: string | null, index: number) =>
  ({ "--field-dark": colourOf(colour, index, "dark"), "--field-light": colourOf(colour, index, "light") }) as CSSProperties;

async function NodeView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, decay } = await requireMember();
  const found = await getNodeWithAncestors(supabase, id).catch(() => null);
  if (!found) notFound();
  const { node, ancestors } = found;
  if (node.level === "field") return <FieldScreen node={node} />;
  // A neutrino has no screen of its own: it opens beside its parent's text.
  if (node.level === "detail" && node.parent_id) redirect(`/node/${node.parent_id}?peek=${node.id}`);
  // Opening a particle re-excites it (a decaying one needs Excite instead). Saved alongside the reads below, not before them.
  const touched = touchParticle(supabase, id, undefined, decay);
  const now = new Date();
  const before = exciteState({ level: node.level, excited_at: node.excited_at ?? now.toISOString(), excite_pending_at: node.excite_pending_at ?? null }, now);
  const halflife = before.decaying ? before : exciteState({ level: node.level, excited_at: now.toISOString(), excite_pending_at: null }, now);
  const kind = kindOf(node.level, ancestors.at(-1)?.level ?? null);
  // It is set in its field's fonts.
  const font = readFont(ancestors[0]?.font);
  // Where the words in this note are, for Interact → Create.
  const here = {
    id: node.id,
    kind,
    fieldId: ancestors[0]?.id ?? node.id,
    hadronId: kind === "hadron" ? node.id : kind === "quark" ? node.parent_id : null,
    neutrinoParentId: kind === "neutrino" ? (node.parent_id ?? node.id) : node.id,
  };
  // Everything that only needs the id is asked at once; the two that need an answer first follow straight after it.
  const pageP = getPage(supabase, id);
  const childrenP = listChildren(supabase, id);
  const neutrinosP = childrenP.then((children) => children.filter((c) => c.level === "detail").map((c) => ({ id: c.id, title: c.title })));
  const [page, children, interactions, pending, neutrinos, needLines, targets, , order] = await Promise.all([
    pageP,
    childrenP,
    listInteractions(supabase, id),
    listPending(supabase, id),
    neutrinosP,
    neutrinosP.then((n) => neutrinosNeedingLines(supabase, n)),
    pageP.then((p) => existingTargets(supabase, p.content)),
    touched,
    fieldOrder(supabase),
  ]);
  const fieldIndex = Math.max(0, order.findIndex((f) => f.id === (ancestors[0]?.id ?? node.id)));
  const fieldColour = ancestors[0]?.colour ?? null;
  const quarks = kind === "hadron" ? children.filter((c) => c.level === "concept").map((c) => ({ id: c.id, title: c.title, symbol: c.symbol ?? null })) : undefined;
  const suggestions = pending.links
    .filter((l) => l.stillThere)
    .map(({ id, phrase, blockId, targetId, targetBlockId, targetTitle, rationale }) => ({ id, phrase, blockId, targetId, targetBlockId, targetTitle, rationale }));
  // Its own neutrinos count as existing too: the editor adds a line for any whose words were deleted.
  const existing = { ...targets, ...Object.fromEntries(neutrinos.map((n) => [n.id, { level: "detail" as const }])) };

  return (
    <PeekHost font={font}>
    <main data-particle data-font={font} className="gauge-page gauge-note" style={fieldInk(fieldColour, fieldIndex)}>
      <PageMenu id={node.id} title={node.title} className="absolute right-3 top-3" />
      <nav className="flex flex-wrap gap-x-5 text-[var(--muted)]" aria-label="Breadcrumb">
        <Link href="/" className="hover:text-[var(--ink)]">Your universe</Link>
        {ancestors.map((a) => (
          <Link key={a.id} href={`/node/${a.id}`} className="hover:text-[var(--ink)]">
            {a.title}
          </Link>
        ))}
      </nav>
      <NodeTitle key={`title-${node.id}`} id={node.id} title={node.title} symbol={node.symbol ?? null} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[var(--muted)]">
        <span>
          A {KIND_LABEL[kind].toLowerCase()}
          {ancestors.length > 0 && ` in ${ancestors.at(-1)!.title}`}
        </span>
        <DeleteNodeButton id={node.id} parentId={node.parent_id} />
        {decay && <Excite key={node.id} id={node.id} initial={halflife} />}
      </div>
      <Interactions key={node.id} nodeId={node.id} initial={interactions} margin />
      <div className="-mx-4 pt-4 md:-mx-12">
        <NoteEditor key={page.id} here={here} noteId={page.id} nodeId={node.id} initialContent={page.content} existing={existing} neutrinos={needLines} quarks={quarks} suggestions={suggestions} updatedAt={page.updated_at} contents />
      </div>
    </main>
    </PeekHost>
  );
}

async function FieldScreen({ node }: { node: Awaited<ReturnType<typeof getNodeWithAncestors>>["node"] }) {
  const { supabase } = await requireMember();
  const [contents, legacy, order, connected] = await Promise.all([
    fieldContents(supabase, node.id),
    legacyFieldNote(supabase, node.id),
    fieldOrder(supabase),
    connectedFields(supabase, node.id),
  ]);
  const index = Math.max(0, order.findIndex((f) => f.id === node.id));
  return (
    <main data-particle className="gauge-page gauge-note" style={fieldInk(node.colour ?? null, index)}>
      <PageMenu id={node.id} title={node.title} className="absolute right-3 top-3" />
      <FieldView field={node} colourIndex={index} contents={contents} legacy={legacy} connected={connected} fieldOrder={order.map((f) => f.id)} />
    </main>
  );
}

export default function NodePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <Suspense fallback={<p className="p-8 text-[var(--muted)]">Loading…</p>}>
        <NodeView params={params} />
      </Suspense>
    </>
  );
}
