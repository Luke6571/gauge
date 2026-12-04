# Gauge — Phase 1 (Skeleton) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A deployed, single-user web app where the owner can sign in, create a hierarchy of nodes (field → topic → concept → detail), write Notion-style notes with LaTeX/code/images, and upload/view PDFs. All data lives in Supabase + R2/B2.

**Architecture:** Next.js App Router (TypeScript) talks to Supabase (Postgres + Auth + Storage) through server-side code only for privileged actions. Big files go straight from the browser to R2/B2 via presigned URLs chosen by a storage router; small images go to Supabase Storage. The map (Phase 2) and AI (Phase 3) build on the schema created here.

**Tech Stack:** Next.js (latest stable, App Router) · TypeScript strict · Tailwind · Supabase (`@supabase/supabase-js`, `@supabase/ssr`) · `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` · BlockNote + KaTeX · `react-pdf` · zod · Vitest + `@electric-sql/pglite` (schema tests) · Playwright (E2E).

**Spec:** `docs/superpowers/specs/2026-12-04-web-of-knowledge-design.md`

## Global Constraints
- App name only in `src/config/app.ts` → `export const APP_NAME = "Gauge"`; nothing else hardcodes it.
- Nothing stored on the Mac: no local DB, no local file storage; dev uses the cloud Supabase project.
- Secrets (`SUPABASE_SERVICE_ROLE_KEY`, R2/B2 keys, later `ANTHROPIC_API_KEY`) are server-only; only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` may be public.
- Single user: every row has `owner_id uuid not null default auth.uid()`; RLS on every table: `owner_id = auth.uid()`. Server code additionally checks `user.id === env.ALLOWED_USER_ID`.
- Node levels exactly: `field | topic | concept | detail`. Each node has at most one `parent_id`; a `field` has none; a child's level is exactly one below its parent's.
- Storage thresholds: images ≤ 2 MB → `supabase`; otherwise `r2` while `r2Used + size ≤ 9.5 GB`, else `b2` while `b2Used + size ≤ 9.5 GB`, else `StorageFullError`. (9.5 GB = 9.5 × 1024³ bytes.)
- Max single upload: 200 MB. Allowed MIME: `application/pdf`, `image/png`, `image/jpeg`, `image/gif`, `image/webp`, `image/svg+xml`.
- Object keys: `${owner_id}/${uuid}` + original extension — never the raw filename.

## Review Focus
1. **A 150 MB lecture PDF** must upload (browser → presigned URL), not hit the hosting body limit → test in Task 4 (`presign` never streams bytes through the server).
2. **Filenames with spaces/unicode/`../`** must not break or escape keys → test `makeObjectKey` in Task 4.
3. **Both buckets full** → user sees "Storage full (R2 9.5 GB, B2 9.5 GB used)", no partial row → test in Task 4.
4. **A second Google/email account signs in** → sees nothing and cannot write → tests in Task 2 (RLS) and Task 3 (`requireOwner`).
5. **Deleting a note/node with attachments** removes the bucket objects too, so storage usage doesn't silently fill → test in Task 5.
6. **Malformed LaTeX** (`\frac{1}{`) renders an inline error, never crashes the editor → test in Task 6.

---

### Task 1: Project scaffold, config and env validation

**Files:**
- Create: `package.json` (via `create-next-app`), `src/config/app.ts`, `src/lib/env.ts`, `vitest.config.ts`, `.env.example`, `.gitignore`
- Test: `src/lib/env.test.ts`

**Interfaces:**
- Produces: `APP_NAME: string`; `serverEnv(): ServerEnv` (zod-parsed: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_USER_ID` (uuid), `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `B2_ENDPOINT`, `B2_KEY_ID`, `B2_APPLICATION_KEY`, `B2_BUCKET`); throws `Error` listing every missing key.

- [ ] **Step 1:** `git init`; `npx create-next-app@latest . --ts --tailwind --app --src-dir --eslint --use-npm --import-alias "@/*"`; add `vitest`, `zod`. Add `"test": "vitest run"`.
- [ ] **Step 2: Write failing test** `serverEnv throws listing missing keys`: with `{}` env, expect error message to contain `ALLOWED_USER_ID` and `R2_BUCKET`; with a full valid fixture, returns the object; with `ALLOWED_USER_ID="abc"` throws (not a uuid).
- [ ] **Step 3:** Run `npm test` → FAIL (module missing).
- [ ] **Step 4:** Implement `src/lib/env.ts` (zod schema, `serverEnv(source = process.env)`), `src/config/app.ts`; use `APP_NAME` in `layout.tsx` metadata. `.env.example` lists every key with empty values; `.gitignore` includes `.env*` except `.env.example`.
- [ ] **Step 5:** `npm test` → PASS; `npm run build` → succeeds.
- [ ] **Step 6:** Commit `chore: scaffold Next.js app with env validation`.

### Task 2: Database schema + RLS

**Files:**
- Create: `supabase/migrations/0001_init.sql`, `test/db/setup.ts`
- Test: `test/db/schema.test.ts`

**Interfaces:**
- Produces tables (all with `id uuid pk default gen_random_uuid()`, `owner_id`, `created_at`):
  - `nodes(title text not null, level node_level not null, parent_id uuid null references nodes on delete restrict, summary text, embedding vector(384), is_ghost bool default false, x float8, y float8, pinned bool default false, created_by text check in ('user','ai') default 'user')`
  - `notes(node_id uuid not null references nodes on delete cascade, content jsonb not null default '[]', plain_text text not null default '', updated_at timestamptz)`
  - `files(node_id uuid references nodes on delete set null, note_id uuid references notes on delete set null, bucket text check in ('supabase','r2','b2'), key text unique not null, size bigint not null check (size > 0), mime text not null, original_name text not null, extracted_text text)`
  - `link_types(name text unique, directed bool, colour text)` seeded: `uses`, `prerequisite_of`, `derived_from`, `example_of`, `related` (undirected).
  - `links(source_id, target_id → nodes on delete cascade, type_id → link_types, status text check in ('suggested','approved','rejected'), confidence real, rationale text, evidence jsonb)`, unique `(source_id, target_id, type_id)`.
  - `suggestions(kind text, payload jsonb, status text default 'pending', job_id uuid)`, `jobs(kind text, status text, input jsonb, tokens_in int, tokens_out int, error text)`.
  - Trigger `check_node_level()`: `field` ⇒ `parent_id is null`; otherwise parent exists and parent.level is exactly one above.
  - View `storage_usage(bucket, bytes)` = sum(size) group by bucket.

- [ ] **Step 1: Write failing tests** (pglite with `vector` extension; `setup.ts` creates stub `auth` schema with `auth.uid()` reading `current_setting('test.uid')`, roles `authenticated`, then applies the migration):
  - `field with parent is rejected`; `concept under field is rejected` (must go under topic); `topic under field accepted`.
  - `deleting a node with children is rejected`; `deleting a node cascades its notes`.
  - `owner B cannot select or update owner A's nodes` (set `test.uid` to B, `select count(*)` → 0; update affects 0 rows).
  - `link_types seeded with 5 rows`; `storage_usage sums by bucket`.
- [ ] **Step 2:** `npm test test/db` → FAIL.
- [ ] **Step 3:** Write the migration (enable `vector`, `pgcrypto`; enum `node_level`; tables; trigger; RLS `enable` + policy `owner_all using (owner_id = auth.uid()) with check (owner_id = auth.uid())` on every table; `link_types` readable by any authenticated user).
- [ ] **Step 4:** `npm test test/db` → PASS.
- [ ] **Step 5:** Apply to the cloud project: `npx supabase link` then `npx supabase db push` (user supplies the project ref). Expected: migration listed as applied.
- [ ] **Step 6:** Commit `feat(db): initial schema with hierarchy rules and RLS`.

### Task 3: Single-user auth

**Files:**
- Create: `src/lib/supabase/server.ts`, `src/lib/supabase/client.ts`, `src/lib/auth.ts`, `src/middleware.ts`, `src/app/login/page.tsx`, `src/app/auth/callback/route.ts`
- Test: `src/lib/auth.test.ts`

**Interfaces:**
- Produces: `createServerSupabase(): SupabaseClient` (cookie-based, `@supabase/ssr`); `createBrowserSupabase()`; `requireOwner(): Promise<{ user: User; supabase: SupabaseClient }>` — throws `UnauthorizedError` (→ 401) if no session or `user.id !== serverEnv().ALLOWED_USER_ID`; `isOwner(userId: string | undefined, allowedId: string): boolean`.

- [ ] **Step 1: Failing tests:** `isOwner(undefined, X) === false`; `isOwner(X, X) === true`; `isOwner(Y, X) === false`; `requireOwner` with mocked session for Y rejects with `UnauthorizedError`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Login = email magic link (`signInWithOtp({ shouldCreateUser: false })`). Middleware redirects unauthenticated requests (except `/login`, `/auth/*`) to `/login`, and signs out + redirects to `/login?error=not-allowed` if the user isn't the owner.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5 (manual, documented in README):** in Supabase dashboard: Auth → disable sign-ups; create the one user; copy its id into `ALLOWED_USER_ID`.
- [ ] **Step 6:** Commit `feat(auth): single-owner login`.

### Task 4: Storage router (Supabase / R2 / B2)

**Files:**
- Create: `src/lib/storage/choose-bucket.ts`, `src/lib/storage/keys.ts`, `src/lib/storage/s3.ts`, `src/lib/storage/index.ts`, `src/app/api/files/presign/route.ts`, `src/app/api/files/complete/route.ts`, `src/app/api/files/[id]/route.ts`
- Test: `src/lib/storage/choose-bucket.test.ts`, `src/lib/storage/keys.test.ts`, `src/app/api/files/presign/route.test.ts`

**Interfaces:**
- Consumes: `requireOwner()`, `serverEnv()`.
- Produces:
  - `type Bucket = 'supabase' | 'r2' | 'b2'`
  - `chooseBucket(file: { size: number; mime: string }, usage: Record<Bucket, number>): Bucket` — throws `StorageFullError` (message includes used GB of R2 and B2).
  - `validateUpload(file: { size: number; mime: string }): void` — throws `UploadRejectedError` for disallowed MIME or > 200 MB.
  - `makeObjectKey(ownerId: string, originalName: string): string` → `${ownerId}/${uuid}${ext}`, ext lowercased, only `[a-z0-9.]`, max 10 chars.
  - `presignUpload(bucket, key, mime): Promise<{ url: string; headers: Record<string,string> }>`; `presignDownload(bucket, key): Promise<string>` (1 h expiry); `deleteObject(bucket, key): Promise<void>`.
  - `POST /api/files/presign {name,size,mime,nodeId?,noteId?}` → `{ uploadUrl, headers, pendingKey, bucket }`; `POST /api/files/complete {pendingKey,bucket,size,mime,name,nodeId?,noteId?}` → `{ file }` (inserts row; verifies object exists via HEAD and size matches); `GET /api/files/:id` → 302 to presigned download; `DELETE /api/files/:id` → deletes object then row.

- [ ] **Step 1: Failing tests (`choose-bucket`):** 1 MB png → `supabase`; 3 MB png → `r2`; 50 MB pdf with r2 = 9.4 GB → `b2`; with r2 = 9.4 GB and b2 = 9.49 GB → throws `StorageFullError` whose message contains `R2` and `B2`; `validateUpload` rejects `application/zip` and 201 MB pdf.
- [ ] **Step 2: Failing tests (`keys`):** `makeObjectKey(o, "Lecture 3 – Stars.PDF")` matches `^o/[0-9a-f-]{36}\.pdf$`; `"../../etc/passwd"` contains no `..` or extra `/`; `"noext"` → no extension.
- [ ] **Step 3: Failing test (presign route):** with mocked `requireOwner`, `storage_usage`, and `presignUpload`, a 150 MB pdf request returns 200 with `bucket: 'r2'` and the handler never reads a request body larger than the JSON (assert `presignUpload` called, no S3 `PutObject`).
- [ ] **Step 4:** Run → FAIL.
- [ ] **Step 5:** Implement. R2 client: `endpoint https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, `region "auto"`; B2 client: `endpoint B2_ENDPOINT`, region parsed from the endpoint host (`s3.<region>.backblazeb2.com`). Supabase bucket name `notes-media` (private) via `createSignedUploadUrl` / `createSignedUrl`. Usage read from `storage_usage` view.
- [ ] **Step 6:** Run → PASS.
- [ ] **Step 7 (manual):** create R2 bucket + API token, B2 bucket (private) + app key, Supabase bucket `notes-media`; set CORS on R2/B2 to allow `PUT` from the app origin and `http://localhost:3000`. Upload a real PDF through the API with curl; confirm the object in the R2 dashboard.
- [ ] **Step 8:** Commit `feat(storage): bucket router with presigned uploads`.

### Task 5: Nodes & notes data layer

**Files:**
- Create: `src/lib/nodes.ts`, `src/lib/notes.ts`, `src/app/actions.ts`
- Test: `src/lib/nodes.test.ts`, `src/lib/notes.test.ts`

**Interfaces:**
- Consumes: `requireOwner()`, `deleteObject()`.
- Produces (server-only; each takes `supabase` as first arg so tests can pass a fake):
  - `type NodeLevel = 'field'|'topic'|'concept'|'detail'`; `childLevel(level): NodeLevel | null`.
  - `createNode(sb, { title, parentId? }): Promise<Node>` — level derived from parent (`field` if none); `detail` parent → throws.
  - `listChildren(sb, parentId: string | null): Promise<Node[]>` ordered by title; `getNodeWithAncestors(sb, id): Promise<{ node: Node; ancestors: Node[] }>` (root first).
  - `renameNode(sb, id, title)`; `deleteNode(sb, id)` — rejects if children exist; deletes attached files' objects first.
  - `getNotes(sb, nodeId)`; `createNote(sb, nodeId)`; `saveNote(sb, id, content: Block[], plainText: string)`; `deleteNote(sb, id)` — deletes attached files' objects first.
  - Server actions in `actions.ts` wrap these with `requireOwner()` and `revalidatePath`.

- [ ] **Step 1: Failing tests:** `childLevel('topic') === 'concept'`, `childLevel('detail') === null`; `createNode` with no parent → level `field`; with a concept parent → `detail`; with a detail parent → throws `"Details cannot have children"`; `deleteNote` on a note with 2 files calls `deleteObject` twice with their bucket/key *before* deleting the row; `deleteNode` with children throws `"Move or delete its children first"`.
- [ ] **Step 2:** Run → FAIL.  **Step 3:** Implement.  **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: node and note data layer`.

### Task 6: Note editor (Markdown-style, LaTeX, code, images)

**Files:**
- Create: `src/components/editor/NoteEditor.tsx`, `src/components/editor/math.tsx`, `src/components/editor/plain-text.ts`, `src/components/editor/use-autosave.ts`
- Test: `src/components/editor/plain-text.test.ts`, `src/components/editor/math.test.tsx`, `src/components/editor/use-autosave.test.ts`

**Interfaces:**
- Consumes: `saveNote` action; presign/complete endpoints for images.
- Produces: `<NoteEditor noteId initialContent />`; `toPlainText(blocks: Block[]): string` (includes LaTeX source wrapped as `$…$` / `$$…$$`, code block text, image alt/caption); `<MathView tex display />`; `useAutosave(value, save, delayMs = 1000)`.

- [ ] **Step 1: Failing tests:**
  - `toPlainText` on a fixture with heading "Tunneling", inline math `\Gamma = e^{-2G}`, a block equation and a python code block → contains `Tunneling`, `$\Gamma = e^{-2G}$`, the code text.
  - `MathView` with `\frac{1}{` renders an element with `role="alert"` containing the KaTeX error and does not throw (`throwOnError: false` plus a try/catch).
  - `useAutosave` (fake timers): three rapid changes → `save` called once after 1000 ms with the last value; flushes on unmount.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement with BlockNote: built-in Markdown shortcuts, headings, lists, code block (with language select); custom inline content `math` (typed `$…$`) and custom block `equation` (typed `$$`), both rendered by `MathView`; image block upload via `uploadFile` → presign/complete → stores `/api/files/:id` URL. Save JSON + `toPlainText` through `useAutosave`.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat(editor): block editor with LaTeX, code and images`.

### Task 7: App pages, PDF upload & viewer, storage meter

**Files:**
- Create: `src/app/page.tsx` (field list), `src/app/node/[id]/page.tsx`, `src/components/NodeTree.tsx`, `src/components/FileUpload.tsx`, `src/components/PdfViewer.tsx`, `src/components/StorageMeter.tsx`, `src/app/settings/page.tsx`, `e2e/phase1.spec.ts`, `playwright.config.ts`, `README.md`
- Test: `e2e/phase1.spec.ts`

**Interfaces:**
- Consumes: everything above.
- Produces: routes `/`, `/node/[id]` (breadcrumb of ancestors, child list with "add child" for the next level, notes with editors, attached files), `/settings` (storage meter per bucket: used / 9.5 GB, Supabase used / 1 GB).

- [ ] **Step 1: Write the E2E test** (runs against the dev Supabase project; logs in via a session created by a service-role helper for `ALLOWED_USER_ID`): create field "Physics" → topic "Quantum Mechanics" → concept "Quantum Tunneling"; type `$E = mc^2$` and see `.katex`; reload → content persisted; upload `e2e/fixtures/sample.pdf` → page 1 canvas visible in the viewer; `/settings` shows R2 usage > 0; delete the file → R2 usage returns to the previous value. Cleanup deletes the created nodes.
- [ ] **Step 2:** `npx playwright test` → FAIL.
- [ ] **Step 3:** Implement the pages and components (`react-pdf` with the worker from `pdfjs-dist`, loading `/api/files/:id`; `FileUpload` = drag/drop → `validateUpload` client-side → presign → `PUT` with progress → complete).
- [ ] **Step 4:** `npx playwright test` → PASS; `npm test` → PASS; `npm run build` → OK.
- [ ] **Step 5:** README: setup of Supabase/R2/B2 accounts, env vars, `db push`, deploy to Vercel (env vars set in the Vercel dashboard, not committed).
- [ ] **Step 6:** Deploy to Vercel; add the production URL to R2/B2 CORS and Supabase Auth redirect URLs; log in on the deployed site.
- [ ] **Step 7:** Commit `feat: phase 1 pages, PDF viewer and storage meter`.
