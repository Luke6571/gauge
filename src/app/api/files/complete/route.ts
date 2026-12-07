import { NextResponse } from "next/server";
import { z } from "zod";
import { requireMember } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { deleteObject, headObject } from "@/lib/storage";
import { UploadRejectedError } from "@/lib/storage/choose-bucket";
import { createAdminSupabase } from "@/lib/supabase/admin";

const Body = z.object({
  pendingKey: z.string().min(1),
  bucket: z.enum(["supabase", "r2", "b2"]),
  size: z.number().int().positive(),
  mime: z.string().min(1),
  name: z.string().min(1).max(300),
  nodeId: z.uuid().optional(),
  noteId: z.uuid().optional(),
});

/** Step 2 of an upload: confirm the object landed, then record it. */
export async function POST(request: Request) {
  try {
    const { user } = await requireMember();
    const body = Body.parse(await request.json());
    const [prefix, rest, ...extra] = body.pendingKey.split("/");
    if (prefix !== user.id || !rest || extra.length) throw new UploadRejectedError("Invalid upload key.");
    const stored = await headObject(body.bucket, body.pendingKey);
    if (!stored) throw new UploadRejectedError("Upload did not complete. Please try again.");
    // From here on the object exists: if we can't record it, remove it so storage never fills invisibly.
    const discard = () => deleteObject(body.bucket, body.pendingKey).catch((e) => console.error("orphan cleanup failed", e));
    if (stored.size !== body.size) {
      await discard();
      throw new UploadRejectedError("Upload did not complete. Please try again.");
    }

    // Only the server may record files, so sizes can't be made up. The database checks the note is this person's too.
    const { data, error } = await createAdminSupabase()
      .from("files")
      .insert({
        owner_id: user.id,
        bucket: body.bucket,
        key: body.pendingKey,
        size: body.size,
        mime: body.mime,
        original_name: body.name,
        node_id: body.nodeId ?? null,
        note_id: body.noteId ?? null,
      })
      .select()
      .single();
    if (error) {
      await discard();
      throw error;
    }
    return NextResponse.json({ file: data });
  } catch (e) {
    return errorResponse(e);
  }
}
