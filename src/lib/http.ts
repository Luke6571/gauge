import { NextResponse } from "next/server";
import { z } from "zod";
import { UnauthorizedError } from "@/lib/auth";
import { StorageFullError, UploadRejectedError } from "@/lib/storage/choose-bucket";

/** Map known errors to HTTP responses; anything else is a 500 without internals. */
export function errorResponse(e: unknown): NextResponse {
  if (e instanceof UnauthorizedError) return NextResponse.json({ error: e.message }, { status: 401 });
  if (e instanceof z.ZodError) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  if (e instanceof UploadRejectedError) return NextResponse.json({ error: e.message }, { status: 400 });
  if (e instanceof StorageFullError) return NextResponse.json({ error: e.message }, { status: 507 });
  console.error(e);
  return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
}
