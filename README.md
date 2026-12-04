# Gauge

A personal, cloud-only map of what you know. Notes live in Supabase; PDFs and slides live in Cloudflare R2 and Backblaze B2. Nothing is stored on your Mac.

- Design: `docs/superpowers/specs/2026-12-04-web-of-knowledge-design.md`
- Phase 1 plan: `docs/superpowers/plans/2026-12-04-phase1-skeleton.md`

## One-time cloud setup (all free tiers)

### 1. Supabase (database + login)
1. Create a project at supabase.com. In **Project Settings → API** copy the URL, `anon` key and `service_role` key.
2. **Authentication → Sign In / Providers → Email**: keep Email enabled and **turn off "Allow new users to sign up"**.
3. **Authentication → Users → Add user**: create yourself (your email). Copy the user's **UID**. That's `ALLOWED_USER_ID`.
4. **Authentication → URL Configuration**: Site URL = your deployed URL; add `http://localhost:3000/**` and `https://<your-app>.vercel.app/**` to Redirect URLs.
5. **Storage → New bucket** named `notes-media`, **private**.
6. Apply the schema:
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```

### 2. Cloudflare R2 (first 10 GB of files)
1. Cloudflare dashboard → R2 → create bucket (e.g. `gauge`).
2. R2 → **Manage API tokens** → create a token with *Object Read & Write* on that bucket. Copy Account ID, Access Key ID and Secret.
3. Bucket → Settings → **CORS policy**:
   ```json
   [{ "AllowedOrigins": ["http://localhost:3000", "https://<your-app>.vercel.app"],
      "AllowedMethods": ["GET", "PUT", "HEAD"], "AllowedHeaders": ["*"],
      "ExposeHeaders": ["Accept-Ranges", "Content-Range", "Content-Length", "ETag"], "MaxAgeSeconds": 3600 }]
   ```
   The exposed headers let the PDF viewer fetch big files page by page instead of downloading all of them first.

### 3. Backblaze B2 (next 10 GB)
1. Create a **private** bucket (e.g. `gauge-b2`). Note its S3 endpoint, e.g. `https://s3.us-west-004.backblazeb2.com`.
2. App Keys → add a key limited to that bucket. Copy keyID and applicationKey.
3. Set CORS (B2 bucket settings → CORS rules → custom) with the same origins, allowing `s3_put`, `s3_get` and `s3_head`, all headers, and exposing `Accept-Ranges`, `Content-Range`, `Content-Length` and `ETag`.

### 4. Environment
Copy `.env.example` to `.env.local` and fill every value. `.env*` files are git-ignored. Never commit them.

## Develop

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # unit + schema tests
npx playwright install chromium && npm run e2e   # end-to-end, against your cloud project
```

## Deploy (Vercel)
Import the repo in Vercel, add every variable from `.env.local` in **Settings → Environment Variables**, then deploy. Add the production URL to Supabase redirect URLs and to R2/B2 CORS.

## Renaming
The app name lives only in `src/config/app.ts`.
