# Gauge — Phase 2a (Notion pages + inline links) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each node is one continuous Notion-style page with inline images/PDFs/files, and phrases link to other pages (or a heading in them) via highlighted inline links that also become graph edges.

**Architecture:** One `notes` row per node holds the BlockNote document. Inline links are a custom inline content `nodeLink` stored in that document; on every save the server derives `links` rows (type `mentions`, status `approved`) from the document, leaving AI `suggested` rows untouched. Uploads are inline blocks (`image`, new `pdf`, `file`) using the Phase 1 presign flow.

**Tech Stack:** as Phase 1 (Next 16.5 + cacheComponents, Supabase, BlockNote 0.57, KaTeX, react-pdf, Vitest + PGlite, Playwright).

**Spec:** `docs/superpowers/specs/2026-12-04-phase2-pages-links-map-design.md` (extends `2026-12-04-web-of-knowledge-design.md`)

## Global Constraints
- One `notes` row per node (unique `node_id`); the page never shows "Notes"/"Files" sections or "+ New note".
- Link type name for in-text links: `mentions` (directed). Derived links have `status='approved'`; sync must never modify `status='suggested'` or `'rejected'` rows.
- `nodeLink` props: `targetId: string`, `targetBlockId: string` (empty = whole page), `label: string`; the inline text is the phrase.
- Link URL format: `/node/<targetId>` or `/node/<targetId>#<targetBlockId>`.
- File URLs inside documents stay `/api/files/<uuid>`; `pdf` block props `{ url, name }`.
- In the schema, the `pdf` spec must come **before** the default `file` spec (BlockNote picks the first `fileBlockAccept` match on drop/paste).
- Cache Components: data reads in pages stay inside `<Suspense>`; `createServerSupabase` already calls `io()`.

## Review Focus
1. **Link to a page that is later deleted** → the highlight renders as a grey struck-through "missing page", no crash; the edge is removed by FK cascade → test in Task 3 (render) and covered by FK.
2. **Self-link** (a page linking to itself) → kept in text, no `links` row (DB check `source<>target`) → test in Task 2.
3. **Same phrase linked twice / two phrases to the same target** → one `links` row per (source, target, type); evidence keeps the first occurrence → test in Task 2.
4. **Existing Phase 1 nodes with several notes** → merged into one page in creation order, nothing lost, attachments re-pointed → test in Task 1.
5. **Dropping a 150 MB PDF into the text** → becomes a `pdf` block with a viewer, not a generic file chip; upload uses presign → test in Task 3 (`fileBlockAccept` order) + E2E in Task 5.

---

### Task 1: Migration 0002: one page per node, `mentions` link type

**Files:**
- Create: `supabase/migrations/0002_pages.sql`
- Test: `test/db/pages.test.ts` (reuse `test/db/setup.ts`; extend `freshDb()` to apply every migration file in `supabase/migrations` in name order)

**Interfaces:**
- Produces: `notes_node_id_key` unique constraint; link type `mentions` (directed, colour `#2563eb`); function none.

- [ ] **Step 1: Failing tests:**
  - `merges multiple notes of one node into one, oldest first`: before applying 0002, insert node + notes with content `[A]` (older) and `[B]`; after 0002, exactly one note for that node with content `[A, B]`, `plain_text` joined with `\n`.
  - `re-points files of merged notes to the surviving note`.
  - `rejects a second note for the same node` (unique violation).
  - `mentions link type exists and is directed`.
  (Test helper: `freshDb({ upTo: "0001" })` applies only migrations ≤ the given prefix, then the test applies `0002` explicitly.)
- [ ] **Step 2:** Run `npx vitest run test/db` → FAIL.
- [ ] **Step 3:** Write the migration: for each node with >1 note, keep the oldest note; set its `content` = concatenation of all notes' `content` arrays ordered by `created_at`; `plain_text` = `string_agg(plain_text, E'\n')`; `update files set note_id = keeper` for the others; delete the others; then `alter table notes add constraint notes_node_id_key unique (node_id)`; `insert into link_types (name, directed, colour) values ('mentions', true, '#2563eb') on conflict do nothing`.
- [ ] **Step 4:** Run → PASS. **Step 5:** `npx supabase db push --remote -p "$SUPABASE_DB_PASSWORD" --yes` (from `.env.local`) → "Applying migration 0002_pages.sql".
- [ ] **Step 6:** Commit `feat(db): one page per node, mentions link type`.

### Task 2: Link extraction + link sync + page data layer

**Files:**
- Create: `src/lib/links.ts`
- Modify: `src/lib/notes.ts` (`getPage`, `saveNote` calls `syncMentionLinks`; purge recognises `pdf`/`file` blocks, which already use `/api/files/<id>` URLs, so it is unchanged), `src/app/actions.ts`
- Test: `src/lib/links.test.ts`, `src/lib/notes.test.ts`

**Interfaces:**
- Produces:
  - `type ExtractedLink = { targetId: string; targetBlockId: string; text: string; blockId: string }`
  - `extractLinks(content: unknown[]): ExtractedLink[]` — walks blocks and children, collects `nodeLink` inline content (also inside table cells), first occurrence per `targetId` wins.
  - `syncMentionLinks(sb, sourceId: string, links: ExtractedLink[]): Promise<void>` — reads `mentions` type id; deletes this source's `approved` `mentions` rows whose target is no longer linked; upserts the rest with `status='approved'`, `evidence={ text, blockId, targetBlockId }`; skips `targetId === sourceId`; never touches `suggested`/`rejected` rows (a phrase linked by hand whose row is `suggested` is promoted to `approved`).
  - `getPage(sb, nodeId): Promise<Note>` — returns the node's note, creating it if missing.
  - `listBacklinks(sb, nodeId): Promise<{ id: string; title: string; text: string }[]>` — approved links targeting the node, joined to source titles.
  - `searchLinkTargets(sb, query: string, excludeId?: string): Promise<LinkTarget[]>` where `type LinkTarget = { nodeId: string; nodeTitle: string; level: NodeLevel; blockId: string; heading: string }` (blockId/heading empty for whole-page results); case-insensitive title match on nodes, plus heading blocks of notes matching the query; max 12, pages first.
  - Server actions: `getPageAction`, `searchLinkTargetsAction(query, excludeId)`, `saveNoteAction(noteId, nodeId, content, plainText)` (now passes `nodeId` for sync).
- Consumes: `fakeSupabase` (add `upsert` and `ilike` support), `purgeFiles`.

- [ ] **Step 1: Failing tests (`links.test.ts`):**
  - `extracts nodeLinks from paragraphs, nested children and table cells` → the 3 links with correct `blockId` and `text`.
  - `keeps the first occurrence per target`.
  - `ignores ordinary links and text`.
  - `syncMentionLinks inserts new, deletes removed approved, leaves suggested alone` (fake DB seeded with an approved link to T1, an approved link to T2, a suggested link to T3; sync with [T1, T4] → approved {T1, T4}, suggested T3 kept, T2 gone).
  - `syncMentionLinks promotes a suggested row when the user links that target by hand`.
  - `syncMentionLinks skips self-links`.
- [ ] **Step 2: Failing tests (`notes.test.ts`):** `getPage creates the page when missing and returns the existing one otherwise`; `saveNote syncs mention links for its node`; `searchLinkTargets returns matching pages and headings, excluding the current page`.
- [ ] **Step 3:** Run → FAIL. **Step 4:** Implement. **Step 5:** Run `npm test` → PASS.
- [ ] **Step 6:** Commit `feat: derive in-text links on save, page + backlink + search queries`.

### Task 3: Editor: inline `nodeLink`, `[[` menu, `pdf` and `file` blocks

**Files:**
- Create: `src/components/editor/node-link.tsx`, `src/components/editor/file-blocks.tsx`, `src/components/editor/link-menu.ts`
- Modify: `src/components/editor/schema.tsx`, `src/components/editor/NoteEditor.tsx`, `src/components/editor/plain-text.ts`
- Test: `src/components/editor/node-link.test.tsx`, `src/components/editor/schema.test.ts`, `src/components/editor/link-menu.test.ts`, `src/components/editor/plain-text.test.ts`

**Interfaces:**
- Consumes: `searchLinkTargetsAction`, `uploadFile`, `PdfViewer` (Phase 1).
- Produces:
  - `NodeLinkView({ targetId, targetBlockId, text, missing })`: a highlighted `<a href={linkHref(...)}>` with class `gauge-link`; when `missing`, a grey struck-through `<span title="Page was deleted">`.
  - `linkHref(targetId, targetBlockId): string` → `/node/<id>` or `/node/<id>#<blockId>`.
  - `linkMenuItems(targets: LinkTarget[], insert: (t: LinkTarget) => void)` → BlockNote suggestion items, titles `"<page>"` or `"<page> › <heading>"`.
  - `schema` block order `{ pdf, ...defaultBlockSpecs, equation }` and inline `{ ...defaults, math, nodeLink }`.
  - `pdf` block: props `{ url: "", name: "" }`, `meta.fileBlockAccept: ["application/pdf", ".pdf"]`; renders a picker button when `url` is empty (upload → `updateBlock`), else `<PdfViewer fileId>` with the name and an "Open" link.
  - `toPlainText` emits a `nodeLink`'s visible text and `pdf`/`file` names.
- Missing-target detection: `NoteEditor` receives `existingIds: string[]` (targets that still exist; computed server-side from the document's links) and passes `missing = !existingIds.includes(targetId)` through editor context.

- [ ] **Step 1: Failing tests:**
  - `node-link.test.tsx`: renders an anchor with href `/node/abc#h1` and class `gauge-link`; a missing target renders `title="Page was deleted"` and no anchor.
  - `schema.test.ts`: the first block spec whose `implementation.meta.fileBlockAccept` matches `application/pdf` is `pdf`; for `image/png` it is `image`; for `application/zip` it is `file`. (Replicates BlockNote's first-match rule over `Object.values(schema.blockSpecs)`.)
  - `link-menu.test.ts`: titles for a page result and a heading result; `onItemClick` calls `insert` with the target.
  - `plain-text.test.ts`: a `nodeLink` contributes its text; a `pdf` block contributes its name.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. `[[`: a `SuggestionMenuController` with `triggerCharacter="["` whose `getItems` returns `[]` unless the character before the trigger is also `[`; on insert, delete the extra `[` and insert `nodeLink` with the text = heading or page title. Clicking a link uses `next/link` navigation; on arrival, `NoteEditor` scrolls `[data-id="<hash>"]` into view and flashes it.
- [ ] **Step 4:** Run → PASS; `npx tsc --noEmit` clean.
- [ ] **Step 5:** Commit `feat(editor): inline page links via [[, inline PDF and file blocks`.

### Task 4: Page layout: sidebar tree, single document, backlinks

**Files:**
- Create: `src/components/Sidebar.tsx`, `src/components/Backlinks.tsx`, `src/app/node/layout.tsx`
- Modify: `src/app/node/[id]/page.tsx` (rewrite), `src/app/page.tsx` (sidebar + a "Start here" empty state), `src/components/NodeControls.tsx` (drop note/file buttons no longer used), `src/app/actions.ts` (`listChildrenAction(parentId)`)
- Test: `src/components/sidebar-tree.test.ts`

**Interfaces:**
- Consumes: `getPage`, `listBacklinks`, `listChildren`, `childLevel`, `NoteEditor`.
- Produces: `buildTree(nodes: GraphNode[]): TreeItem[]` (`TreeItem = GraphNode & { children: TreeItem[] }`, sorted by title, orphans at the root) used by `Sidebar` (client; loads the whole tree once via `listAllNodesAction()`, expand/collapse state in `localStorage`, current node highlighted, "+" on hover adds a child of the next level, "+ Add field" at the bottom).
- Page: breadcrumb · level chip · editable title · delete · `Backlinks` (one line "Linked from: A, B" when any) · `NoteEditor` for the single page document. No other sections.

- [ ] **Step 1: Failing tests:** `buildTree nests by parent_id and sorts by title`; `buildTree puts nodes whose parent is missing at the root`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS; `npm run build` OK.
- [ ] **Step 5:** Commit `feat: Notion-style page with sidebar tree and backlinks`.

### Task 5: E2E: pages and links against the live project

**Files:**
- Modify: `e2e/phase1.spec.ts` → rename to `e2e/pages.spec.ts` (update for the single page: no "+ New note"; upload by dropping/`/pdf`)
- Create: `e2e/links.spec.ts`

- [ ] **Step 1: Write `links.spec.ts`:** create field → topic "Quantum Mechanics" → concept "Quantum Tunneling" with heading `## In stellar cores`; create concept "Stellar nuclear fusion" (under another topic); in its page type `Protons fuse via ` then `[[tunn`, choose "Quantum Tunneling › In stellar cores"; expect a `.gauge-link` with text "Quantum Tunneling › In stellar cores"… then rename the phrase? (No: the inserted text is the heading/page title; the user can edit it.) Wait for "Saved"; click the link → URL `/node/<id>#<blockId>`; the "Linked from: Stellar nuclear fusion" line is visible; the DB has one approved `mentions` link. Delete the phrase → after save, the backlink line disappears.
- [ ] **Step 2:** In `pages.spec.ts`: upload a PDF via `/pdf` → `.react-pdf__Page canvas` visible inside the editor; reload → still there.
- [ ] **Step 3:** `npx playwright test` → both PASS (cleanup in `afterAll` as in Phase 1).
- [ ] **Step 4:** Commit `test(e2e): pages and in-text links`.
