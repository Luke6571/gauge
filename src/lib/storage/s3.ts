import "server-only";
import { S3Client } from "@aws-sdk/client-s3";
import { serverEnv } from "@/lib/env";

// Presigned browser PUTs: never bake a checksum into the URL (the SDK would sign the
// CRC32 of an empty body and R2 rejects the real upload).
const checksumOpts = { requestChecksumCalculation: "WHEN_REQUIRED", responseChecksumValidation: "WHEN_REQUIRED" } as const;

let r2: S3Client | undefined;
let b2: S3Client | undefined;

export function r2Client(): { client: S3Client; bucket: string } {
  const env = serverEnv();
  r2 ??= new S3Client({
    ...checksumOpts,
    region: "auto",
    endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
  });
  return { client: r2, bucket: env.R2_BUCKET };
}

/** B2 region is the second label of the endpoint host: s3.<region>.backblazeb2.com */
export function b2Region(endpoint: string): string {
  return new URL(endpoint).hostname.split(".")[1] ?? "us-west-004";
}

export function b2Client(): { client: S3Client; bucket: string } {
  const env = serverEnv();
  b2 ??= new S3Client({
    ...checksumOpts,
    region: b2Region(env.B2_ENDPOINT),
    endpoint: env.B2_ENDPOINT,
    credentials: { accessKeyId: env.B2_KEY_ID, secretAccessKey: env.B2_APPLICATION_KEY },
  });
  return { client: b2, bucket: env.B2_BUCKET };
}
