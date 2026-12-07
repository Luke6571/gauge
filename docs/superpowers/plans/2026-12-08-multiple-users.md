# Multiple Users Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** People the user invites can sign in with Google and have their own private Gauge.

**Architecture:** Existing per-owner row security stays the base. Membership is a mark in the sign-in token, checked locally. The connector, which bypasses row security, goes through a client that always applies the owner.

**Tech Stack:** Next.js 16.5 (read `node_modules/next/dist/docs/` before writing Next code), Supabase, Vitest, PGlite, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-08-multiple-users-design.md`

## Global Constraints

- Work on branch `multiple-users`. Commit there per task; don't push or merge without the user's yes.
- Free plans only; no new dependencies.
- **Ask the user before `supabase db push`.** e2e runs use the live project, so none run before that yes.
- Page loads make no new sign-in or membership network calls.
- `ALLOWED_USER_ID` and `GAUGE_MCP_TOKEN` keep working unchanged for the user.
- Supabase sign-ups stay off.

## Review Focus

1. Someone removed with a Gauge tab or Claude key still active: the key stops at once, the tab within an hour (Tasks 2, 4).
2. Inviting an email with capitals or spaces, one already invited, or one removed earlier: one account, notes restored (Task 5).
3. Other people's headings filling the search limit, so your own matches vanish (Tasks 3, 4).
4. Two people sharing a browser: the second sees nothing of the first's, including pages held for 5 minutes (Task 6).
5. Cancelling Google sign-in or using an uninvited account: a clear message, no loop (Task 6).

---

### Task 1: Prove Google sign-in with sign-ups off

**Files:** Modify `README.md` (new section "Google sign-in").

- [ ] **Step 1: Write the README steps.** Google Cloud: create a project; set the consent screen to External and publish it (in "Testing" only listed people get in); create a Web OAuth client with redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`. Supabase → Sign In / Providers → Google: paste the ID and secret. Keep sign-ups off.
- [ ] **Step 2: The user does that setup**, and names a second Google account they're happy to test with.
- [ ] **Step 3: With the user's yes, create that test account** through the Supabase dashboard (Add user, auto-confirm).
- [ ] **Step 4: The user opens** `https://<project-ref>.supabase.co/auth/v1/authorize?provider=google&redirect_to=http://localhost:3000/auth/callback` with that account, then with an uninvited one. Gauge rejects both for now.
  Expected in Supabase → Users: the test account keeps its UID and gains Google; the uninvited one isn't there. **Otherwise stop** and agree another method.
- [ ] **Step 5: Commit** `docs: how to set up Google sign-in`.

Tasks 2–5 can be built while waiting on Step 2, but nothing goes live until Step 4 passes.

### Task 2: Members

**Files:** Create `src/lib/members.ts`, `src/lib/members.test.ts`. Modify `src/lib/auth.ts`, `src/lib/auth.test.ts`, `src/proxy.ts`, `src/components/ReviewCount.tsx`, and every `requireOwner` caller and mock.

**Interfaces — Produces:**
- `members.ts` (no `server-only`; `proxy.ts` imports it): `isMember(user: { id?: string; app_metadata?: Record<string, unknown> } | null, adminId: string | undefined): boolean`
- `auth.ts`: `requireMember(): Promise<{ user: { id: string }; supabase: SupabaseClient; isAdmin: boolean }>`; `requireAdmin()`, same return. Both throw `UnauthorizedError`. `requireOwner` and `isOwner` are deleted.

- [ ] **Step 1: Failing tests.** `isMember`: null → false; admin id with no mark → true; other id with `gauge_member: true` → true; other id with no mark, `false`, or `"true"` → false; undefined id with undefined adminId → false. `requireMember`: marked → `isAdmin: false`; admin → `isAdmin: true`; unmarked → throws; never calls `getUser`. `requireAdmin`: marked non-admin → throws.
- [ ] **Step 2:** `npx vitest run src/lib/members.test.ts src/lib/auth.test.ts` → FAIL.
- [ ] **Step 3: Implement.** Claims map as `{ id: claims.sub, app_metadata: claims.app_metadata }`. The proxy redirects a signed-in non-member to `/login?error=not-invited`. Message: "Not signed in".
- [ ] **Step 4:** `npm test && npx tsc --noEmit && npm run lint` → clean; `grep -rn "requireOwner\|isOwner" src` → empty.
- [ ] **Step 5: Commit** `feat(auth): let in members, not only the owner`.

### Task 3: Database

**Files:** Create `supabase/migrations/0010_members.sql`, `test/db/members.test.ts`. Modify `test/db/schema.test.ts` (file keys start with `OWNER_A`), `src/lib/storage/index.ts`.

**Interfaces — Produces:**
- `storage_totals()` → `(bucket text, bytes bigint)`, everyone's files.
- `search_headings(q text, exclude_node uuid, lim int default 10, for_owner uuid default null)`.
- Table `mcp_tokens(user_id uuid primary key, token_hash text not null unique, created_at timestamptz not null default now())`.

- [ ] **Step 1: Failing tests**, as A and B:
  - B inserting a node, note, link (either end) or file (node or note) pointing at A's row rejects with `/different owner|not found/i`; so does updating B's own row to point there. The same inserts by A succeed.
  - With role reset (as the connector runs), a B-owned note on A's node also rejects with `/different owner/i`.
  - Deleting A's node with a file still works and sets the file's `node_id` to null.
  - B inserting a file keyed `${OWNER_A}/x.pdf` rejects; keyed `${OWNER_B}/x.pdf` succeeds.
  - A has 100 bytes and B has 50 in r2: `storage_totals()` as B gives 150. `anon` can't execute it.
  - A has 12 headings "Spin" and B has 1: with role reset, `search_headings('Spin', null, 10, OWNER_B)` returns only B's. As B without `for_owner`, also only B's.
  - A row in `mcp_tokens`: both see 0 rows and can't insert.
- [ ] **Step 2:** `npx vitest run test/db` → FAIL.
- [ ] **Step 3: Write the migration.**
  - `check_same_owner()`: trigger with `TG_ARGV` as column/table pairs; for each non-null column, raise `'% points at a row with a different owner'` unless that table has a row with that id and `owner_id = new.owner_id`. Before insert or update on `nodes(parent_id→nodes)`, `notes(node_id→nodes)`, `links(source_id, target_id→nodes)`, `files(node_id→nodes, note_id→notes)`.
  - `alter table files add constraint files_key_owner check (key like owner_id::text || '/%') not valid`.
  - `storage_totals`: `security definer set search_path = public`; revoke from `public, anon`; grant to `authenticated`.
  - Drop and recreate `search_headings` (a second signature would be ambiguous) with `and (for_owner is null or n.owner_id = for_owner)`; re-grant.
  - `mcp_tokens`: row security on, no policies; revoke all from `anon, authenticated`.
- [ ] **Step 4:** `getUsage(sb)` calls `sb.rpc("storage_totals")`; same return type.
- [ ] **Step 5:** `npm test` → PASS.
- [ ] **Step 6: Commit** `feat(db): keep people's rows apart; count storage across everyone`.

### Task 4: Connector per person

**Files:** Create `src/lib/ai/owned.ts`, `src/lib/ai/owned.test.ts`, `src/lib/ai/keys.ts`, `src/lib/ai/keys.test.ts`. Modify `src/app/api/mcp/route.ts`.

**Interfaces**
- Consumes: `isMember` (Task 2); `mcp_tokens`, `for_owner` (Task 3); `checkBearer`.
- Produces: `ownedClient(sb: SupabaseClient, ownerId: string): SupabaseClient`. In `keys.ts`: `createKey(sb, userId): Promise<string>` (replaces any earlier key), `deleteKey(sb, userId): Promise<void>`, `keyMadeAt(sb, userId): Promise<string | null>`, `whoseKey(sb, header: string | null, admin: { id: string; token?: string }): Promise<string | null>`. All take the service-role client.

- [ ] **Step 1: Failing tests for `ownedClient`**, on a `fakeSupabase` holding A's and B's rows (extend the fake if needed). As B:
  - `select`, `update` and `delete` on `nodes`, `notes`, `files`, `links`, `suggestions` touch only B's rows.
  - `insert` sets `owner_id` to B even when given A.
  - `link_types` reads normally; writing to it, `upsert`, and any other table throw.
  - `rpc("search_headings", …)` adds `for_owner: B`; any other rpc throws.
  - Every tool, with A's ids: `getPageTool`, `readFileTool` and `suggestLinks` throw; `suggestPages` gives "unknown parent page"; `listPagesTool` and `searchLinkTargets` show only B's; `markProcessed` leaves A's note unchanged.
- [ ] **Step 2: Failing tests for keys.** Key matches `/^gauge_[A-Za-z0-9_-]{43}$/`; the table holds its SHA-256 hex, never the key; making a second stops the first. `whoseKey`: member's key → their id; admin's env token → admin id; no header, wrong key, unmarked account, or `banned_until` in the future → null.
- [ ] **Step 3:** run both → FAIL.
- [ ] **Step 4: Implement.** `whoseKey` tries `checkBearer` first, then the hash, then `auth.admin.getUserById`. The route becomes `buildServer(ownerId)` using `ownedClient`; null → 401 (503 is gone, since keys no longer depend on the env token). Fix the "Only for storage operations" comment in `admin.ts`.
- [ ] **Step 5:** `npm test` → PASS.
- [ ] **Step 6: Commit** `feat(connector): a key per person, limited to their notes`.

### Task 5: People and keys in Settings

**Files:** Create `src/lib/people.ts`, `src/lib/people.test.ts`, `src/app/settings/actions.ts`, `src/app/settings/actions.test.ts`, `src/components/PeopleList.tsx`, `src/components/ClaudeKey.tsx`. Modify `src/app/settings/page.tsx`, `src/app/layout.tsx` (nav "Storage" → "Settings").

**Interfaces**
- Consumes: `requireMember`, `requireAdmin`, Task 4's key functions.
- Produces: `Person = { id: string; email: string; isAdmin: boolean; joined: boolean }`; `listPeople(sb, adminId): Promise<Person[]>`, `invite(sb, email): Promise<void>`, `remove(sb, id, adminId): Promise<void>`. Actions `inviteAction(email)`, `removeAction(id)`, `makeKeyAction()`, `deleteKeyAction()`, returning the `Result` shape from `src/app/actions.ts`.

- [ ] **Step 1: Failing tests for `people`**, on a fake `auth.admin`:
  - `invite(" Sam@Gmail.com ")` creates `sam@gmail.com` with `email_confirm: true`, `app_metadata: { gauge_member: true }`. `invite("nope")` throws "That doesn't look like an email address."
  - Inviting an existing email creates nothing and sets the mark plus `ban_duration: "none"`.
  - `remove` sets `gauge_member: false`, `ban_duration: "876000h"`, and deletes their key. Removing the admin throws "You can't remove yourself."
  - `listPeople`: admin first, then marked accounts only; `joined` is whether `last_sign_in_at` is set. Reads past the first page of accounts.
- [ ] **Step 2: Failing tests for actions.** A non-admin member calling `inviteAction` or `removeAction` gets `ok: false` and no admin call happens. `makeKeyAction` uses the signed-in id and takes no id from the browser.
- [ ] **Step 3:** run both → FAIL.
- [ ] **Step 4: Implement** the spec's Settings sketch. People renders only for the admin. Remove asks first: "Remove sam@gmail.com? Their notes are kept in case you invite them again." After inviting: "Send them this address: <origin>". A new key shows once with Copy, plus the connector address `<origin>/api/mcp`. Storage text becomes "Shared by everyone."
- [ ] **Step 5:** `npm test && npx tsc --noEmit && npm run lint` → clean.
- [ ] **Step 6: Commit** `feat(settings): invite people; a Claude key each`.

### Task 6: Google button and sign out

**Files:** Create `src/components/SignOut.tsx`, `src/components/SignOut.test.tsx`. Modify `src/app/login/LoginForm.tsx`, `src/app/auth/callback/route.ts`, `src/app/auth/callback/route.test.ts`, `src/app/settings/page.tsx`.

- [ ] **Step 1: Failing callback tests.** `error_code=signup_disabled` or `user_banned` → `/login?error=not-invited`; any other `error` → `/login?error=google`; existing cases unchanged.
- [ ] **Step 2: Failing sign-out test.** Removes `localStorage` keys starting `gauge:`, keeps others, calls `signOut({ scope: "local" })`, then does a full load of `/login` (which drops pages held in the browser). If `signOut` fails, shows "Couldn't sign out. Try again." and stays.
- [ ] **Step 3:** run both → FAIL.
- [ ] **Step 4: Implement.** "Continue with Google" above the form: `signInWithOAuth({ provider: "google", options: { redirectTo: origin + "/auth/callback", queryParams: { prompt: "select_account" } } })`. Login also reads `error_code` after "#". Messages: `not-invited` → "That account hasn't been invited."; `google` → "Google sign-in didn't finish. Try again."
- [ ] **Step 5:** `npm test` → PASS.
- [ ] **Step 6: Commit** `feat(login): continue with Google; sign out`.

### Task 7: Go live and check

**Files:** Create `e2e/members.spec.ts`. Modify `README.md`, `.env.example` if it describes a single user.

- [ ] **Step 1:** `npm test && npm run lint && npm run build` → clean.
- [ ] **Step 2: Read-only check of live data:** rows that break the new same-owner or file-key rules. Expected: 0. Any found: stop and show the user.
- [ ] **Step 3: Ask the user**, then `npx supabase db push`.
- [ ] **Step 4: e2e**, with two throwaway accounts created through the admin API (`@example.com`, deleted afterwards along with their rows): B can't open A's page by address; B's map is empty; B's Settings has no People; B's key lists only B's pages; after removal B's key gets 401. Then the full `npm run e2e`.
- [ ] **Step 5: The user** invites the test account, signs in as it with Google, and confirms their own Gauge is unchanged.
- [ ] **Step 6: One opus reviewer** checks the whole branch; fix what it finds.
- [ ] **Step 7: Commit** `test(e2e): people can't reach each other's notes`. Ask about merging.
