import { NextResponse } from "next/server";
import { requireMember } from "@/lib/auth";
import { errorResponse } from "@/lib/http";
import { deleteObject, presignDownload, type Bucket } from "@/lib/storage";

type Ctx = { params: Promise<{ id: string }> };

async function findFile(id: string) {
  const { supabase } = await requireMember();
  const { data } = await supabase.from("files").select("id, bucket, key").eq("id", id).maybeSingle();
  return { supabase, file: data as { id: string; bucket: Bucket; key: string } | null };
}

/** Redirects to a short-lived signed download URL. */
export async function GET(_req: Request, { params }: Ctx) {
  try {
    const { file } = await findFile((await params).id);
    if (!file) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.redirect(await presignDownload(file.bucket, file.key), 302);
  } catch (e) {
    return errorResponse(e);
  }
}

/** Deletes the stored object first, then the row, so storage never holds orphans we can't see. */
export async function DELETE(_req: Request, { params }: Ctx) {
  try {
    const { supabase, file } = await findFile((await params).id);
    if (!file) return NextResponse.json({ error: "Not found" }, { status: 404 });
    await deleteObject(file.bucket, file.key);
    const { error } = await supabase.from("files").delete().eq("id", file.id);
    if (error) throw error;
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    return errorResponse(e);
  }
}
