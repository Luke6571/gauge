import { everyRow } from "@/lib/every-row";
import { NoteBones } from "@/components/Bones";
import { Suspense } from "react";
import { ReviewQueue, type ReviewItem } from "@/components/review/ReviewQueue";
import { listPending } from "@/lib/ai/suggest";
import { requireMember } from "@/lib/auth";
import { byOrder } from "@/lib/order";
import { kindOfLevel, kindWord } from "@/lib/particles";
import { fieldColour } from "@/lib/theme";

type Row = { id: string; title: string; level: string; parent_id: string | null; sort_order: number | null; colour: string | null };

async function ReviewList() {
  const { supabase } = await requireMember();
  const [{ links, pages }, { data }] = await Promise.all([listPending(supabase), everyRow(() => supabase.from("nodes").select("id, title, level, parent_id, sort_order, colour"))]);
  const rows = (data ?? []) as Row[];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const fields = rows.filter((r) => r.level === "field").sort(byOrder);
  const colourOf = (id: string | null) => {
    let at = id ? byId.get(id) : undefined;
    for (let i = 0; at && at.level !== "field" && i < 5; i++) at = at.parent_id ? byId.get(at.parent_id) : undefined;
    const index = at ? fields.findIndex((f) => f.id === at.id) : fields.length;
    return { dark: fieldColour(at?.colour ?? null, Math.max(0, index), "dark"), light: fieldColour(at?.colour ?? null, Math.max(0, index), "light") };
  };
  const items: ReviewItem[] = [
    ...pages.map((p): ReviewItem => {
      const kind = kindWord(kindOfLevel(p.level));
      const where = p.parentTitle ?? "Your universe";
      return {
        kind: "page",
        id: p.id,
        from: `Claude would make a new ${kind} in`,
        fromId: p.parentId,
        before: "",
        phrase: where,
        after: "",
        to: "It would be called",
        target: p.title,
        why: p.rationale,
        colours: [colourOf(p.parentId), colourOf(p.parentId)],
        canAccept: true,
        name: `New ${kind}: ${p.title}`,
      };
    }),
    ...links.map(
      (l): ReviewItem => ({
        kind: "link",
        id: l.id,
        from: `In ${l.sourceTitle}, you wrote`,
        fromId: l.sourceId,
        ...l.sentence,
        to: "Claude would link it to",
        target: l.targetTitle,
        why: l.rationale,
        colours: [colourOf(l.sourceId), colourOf(l.targetId)],
        canAccept: l.stillThere,
        name: `${l.sourceTitle} to ${l.targetTitle}`,
      }),
    ),
  ];
  return <ReviewQueue items={items} />;
}

export default function ReviewPage() {
  return (
    <main className="relative flex min-h-[calc(100vh-64px)] flex-col overflow-hidden px-5 pb-6 pt-2 md:px-9">
      <h1 data-text className="relative self-start font-serif text-[32px] tracking-[-0.01em] md:text-[40px]">
        Review
      </h1>
      <Suspense fallback={<div className="max-w-xl pt-[14vh]"><NoteBones title={false} /></div>}>
        <ReviewList />
      </Suspense>
    </main>
  );
}
