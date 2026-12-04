import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

const rows = z
  .array(z.object({ id: z.string().min(1), x: z.number().finite(), y: z.number().finite(), pinned: z.boolean() }))
  .max(500);

export type PositionRow = z.infer<typeof rows>[number];

/** Remember where nodes sit on the map (and whether the user pinned them by dragging). */
export async function savePositions(sb: SupabaseClient, input: PositionRow[]): Promise<void> {
  for (const r of rows.parse(input)) {
    const { error } = await sb.from("nodes").update({ x: r.x, y: r.y, pinned: r.pinned }).eq("id", r.id);
    if (error) throw error;
  }
}
