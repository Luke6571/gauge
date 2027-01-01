import { Suspense } from "react";
import { Orbit } from "@/components/Bones";
import { MapView } from "@/components/client-only";
import { requireMember } from "@/lib/auth";
import { loadGraph } from "@/lib/map/load";

async function MapData() {
  const { supabase, decay } = await requireMember();
  const graph = await loadGraph(supabase, decay);
  return <MapView {...graph} />;
}

export default function MapPage() {
  return (
    <Suspense fallback={<Orbit />}>
      <MapData />
    </Suspense>
  );
}
