// Sets B2 bucket CORS through the S3 API (Backblaze's web UI can only create download-only rules).
// Usage: node scripts/set-b2-cors.mjs http://localhost:3000 https://your-app.vercel.app
// The bucket must have no "B2 Native" CORS rules (UI: "Do not share any files with any origin").
import { readFileSync } from "node:fs";
import { PutBucketCorsCommand, S3Client } from "@aws-sdk/client-s3";

const origins = process.argv.slice(2);
if (!origins.length) throw new Error("Pass at least one origin, e.g. http://localhost:3000");
const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split("\n")
    .filter((l) => l.includes("="))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
const region = new URL(env.B2_ENDPOINT).hostname.split(".")[1];
const client = new S3Client({
  region,
  endpoint: env.B2_ENDPOINT,
  credentials: { accessKeyId: env.B2_KEY_ID, secretAccessKey: env.B2_APPLICATION_KEY },
});
await client.send(
  new PutBucketCorsCommand({
    Bucket: env.B2_BUCKET,
    CORSConfiguration: {
      CORSRules: [
        {
          AllowedOrigins: origins,
          AllowedMethods: ["GET", "PUT", "HEAD"],
          AllowedHeaders: ["*"],
          ExposeHeaders: ["Accept-Ranges", "Content-Range", "Content-Length", "ETag"],
          MaxAgeSeconds: 3600,
        },
      ],
    },
  }),
);
console.log(`B2 CORS set for: ${origins.join(", ")}`);
