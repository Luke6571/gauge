import { Suspense } from "react";
import { MapView } from "@/components/client-only";
import { requireMember } from "@/lib/auth";
import { loadGraph } from "@/lib/map/load";

async function MapData() {
  const { supabase } = await requireMember();
  const graph = await loadGraph(supabase);
  return <MapView {...graph} />;
}

export default function MapPage() {
  return (
    <Suspense fallback={<p className="p-8 text-[var(--muted)]">Loading map…</p>}>
      <MapData />
    </Suspense>
  );
}
