import { NextResponse } from "next/server";
import { z } from "zod";
import { requireMember } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { getUsage, presignUpload } from "@/lib/storage";
import { chooseBucket, validateUpload } from "@/lib/storage/choose-bucket";
import { makeObjectKey } from "@/lib/storage/keys";

const Body = z.object({
  name: z.string().min(1).max(300),
  size: z.number().int().positive(),
  mime: z.string(),
});

/** Step 1 of an upload: pick a bucket and hand the browser a signed PUT URL. Bytes never pass through here. */
export async function POST(request: Request) {
  try {
    const { user, supabase } = await requireMember();
    const body = Body.parse(await request.json());
    validateUpload(body);
    const bucket = chooseBucket(body, await getUsage(supabase));
    const pendingKey = makeObjectKey(user.id, body.name);
    const { url, headers } = await presignUpload(bucket, pendingKey, body.mime, body.size);
    return NextResponse.json({ uploadUrl: url, headers, pendingKey, bucket });
  } catch (e) {
    return errorResponse(e);
  }
}
