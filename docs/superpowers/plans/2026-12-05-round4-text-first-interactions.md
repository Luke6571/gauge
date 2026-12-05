# Round 4 — Text-first Interactions and Neutrinos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (the user chose native execution) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every interaction comes from highlighted words; neutrinos live inside the text and open in a side peek; hadrons hold their quarks as page blocks; Interact can create the particle it points at.

**Architecture:** Highlights stay the editor's existing `nodeLink` inline content; saving a note already turns them into `links` rows (`syncTextLinks`), so the summary and map follow the text. A new `particlePage` block shows a quark inside its hadron's note. Pure functions in `src/lib/note-blocks.ts` build and repair note content (append highlight lines, ensure quark blocks); the server uses them when a particle opens and in a one-off tidy step. Neutrinos have no screen: `/node/{neutrino}` redirects to the parent with `?peek=`.

**Tech Stack:** Next.js 16 (app router, server actions), React 19, BlockNote 0.57, Supabase, Vitest (+ fake Supabase, PGlite db tests), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-text-first-interactions-design.md` (project 1 only).

## Global Constraints

- Every interaction row comes from words: nothing in the UI creates an `origin 'manual'` row any more.
- Every highlight of a neutrino is a weak interaction, its own parent's included.
- No kind names, legend or origin tags in a particle's interaction summary; lines are coloured by kind only.
- Fields are not Interact targets and have no interactions of their own.
- Migration 0008 lets a neutrino (`detail`) sit under a hadron (`topic`); ask the user before `npx supabase db push --remote`.
- Hadronize keeps the quark's neutrinos as the new hadron's neutrinos (one update); the "finish a half-done Hadronize" offer goes.
- A neutrino has no screen; `/node/{neutrino}` → `/node/{parent}?peek={neutrino}`.
- Vocabulary test: no "topic", "concept", "detail", "page" in UI text ("page block" is a code name only; the UI just shows the quark, e.g. "Open Pauli matrices").
- Work on branch `round4`; ledger in the plan workspace, copied to `docs/superpowers/plans/2026-12-05-round4-ledger.md` at the end. Area tests while building; full suite once at the end.

## Review Focus

1. The user deletes the words that highlight a neutrino (or a quark's block): the particle must not vanish — reopening the parent appends a line/block for it at the end. Test in Task 2 (pure) and Task 6/7 e2e.
2. A highlight pointing at a particle that was later deleted shows as struck-through text, never a broken peek or crash. Test in Task 6.
3. Interact "create quark" with a new hadron name that matches an existing hadron's name: the picker offers the existing hadron first; creating a duplicate name is still allowed only by an explicit "New hadron" choice. Test in Task 5.
4. Opening `/node/{neutrino}` for a neutrino whose parent is a hadron, a quark or a lepton all land on the parent with the peek open. Test in Task 6.
5. The tidy step run twice does nothing the second time (no duplicate lines). Test in Task 3.

---

### Task 1: Neutrinos may sit under hadrons; Hadronize keeps neutrinos

**Files:**
- Create: `supabase/migrations/0008_neutrinos_under_hadrons.sql`, `test/db/neutrinos.test.ts`
- Modify: `src/lib/levels.ts` (`allowedChildLevels("topic")` → `["concept", "detail"]`), `src/lib/particles.ts` (`kindsUnder("hadron")` → `["quark", "neutrino"]`), `src/lib/particles.test.ts`, `src/lib/nodes.test.ts`, `src/lib/moves.ts`, `src/lib/moves.test.ts`, `src/components/Moves.tsx`, `src/app/node/[id]/page.tsx` (drop `hasNeutrinos`), `src/lib/map/physics.test.ts`

**Interfaces:**
- Produces: `check_node_level()` also returns `new` when `new.level = 'detail' and parent_level = 'topic'`. `movesFor(kind)` back to one argument. `hadronize(sb, id)`: a quark only; one update (`level 'topic'`, parent = field); children untouched (neutrinos stay neutrinos); clears positions as before.

- [ ] **Step 1: Failing tests:** db test — a detail under a topic inserts; a detail under a field still fails. `kindsUnder("hadron")` = `["quark","neutrino"]`; `createParticle` of a neutrino under a hadron works. `moves.test.ts` — hadronize leaves `up`/`down` as `detail` under the new hadron; a hadron is refused ("That move doesn't fit a hadron"); remove the "finishes a hadronize that stopped halfway" and `movesFor(..., {hasNeutrinos})` tests. `physics.test.ts` — a neutrino under a hadron is drawn as `neutrino`.
- [ ] **Step 2: Run** `npx vitest run test/db/neutrinos.test.ts src/lib/particles.test.ts src/lib/nodes.test.ts src/lib/moves.test.ts src/lib/map/physics.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(neutrinos): a hadron can hold neutrinos; hadronize keeps them`. Then **ask the user** to approve `npx supabase db push --remote` (e2e in later tasks needs it).

### Task 2: Note content helpers

**Files:**
- Create: `src/lib/note-blocks.ts`, `src/lib/note-blocks.test.ts`
- Modify: `src/lib/notes.ts` (+ `writeNote`)

**Interfaces:**
- Produces:
  - `highlightLine(prefix: string, target: { id: string; title: string }): Block` — a paragraph `[{text prefix}, nodeLink{targetId, targetBlockId:"", label:title, content:title}]`.
  - `pageBlock(nodeId: string): Block` — `{ type: "particlePage", props: { nodeId }, children: [] }` (no `id`; BlockNote assigns one).
  - `highlightedIds(content): Set<string>` — targets of every `nodeLink` (wraps `extractLinks`).
  - `pageBlockIds(content): string[]` — `nodeId`s of `particlePage` blocks, in order (nested too).
  - `ensureNeutrinoLines(content, neutrinos: {id,title}[]): { content; changed: boolean }` — appends `highlightLine("", n)` for each neutrino not in `highlightedIds`.
  - `ensureQuarkBlocks(content, quarkIds: string[]): { content; changed: boolean }` — appends a `pageBlock` for each quark without one; removes `particlePage` blocks whose `nodeId` isn't in `quarkIds`.
  - `writeNote(sb, nodeId, content): Promise<void>` (notes.ts) — `getPage` then `saveNote(sb, page.id, content, toPlainText(content))` (move `toPlainText` from `src/components/editor/plain-text.ts` to `src/lib/plain-text.ts`, re-exported from the old path), so links resync.

- [ ] **Step 1: Failing tests:** `ensureNeutrinoLines` appends one line per wordless neutrino, none for one already highlighted (in a nested block or table cell too), and `changed:false` when nothing to do; running it twice on its own output changes nothing (Review Focus 5/1). `ensureQuarkBlocks` appends missing, keeps order of existing, drops a block for a quark that left, idempotent. `writeNote` with the fake: updates content, plain text, and creates a `text` link row for a highlight.
- [ ] **Step 2: Run** `npx vitest run src/lib/note-blocks.test.ts src/lib/notes.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS (plus `src/components/editor` tests, for the moved plain-text).
- [ ] **Step 5: Commit** `feat(notes): helpers that keep highlights and quark blocks in a note`.

### Task 3: The one-off tidy step

**Files:**
- Create: `src/lib/tidy.ts`, `src/lib/tidy.test.ts`, `src/app/tidy/page.tsx`, `src/components/TidyView.tsx`
- Modify: `src/app/actions.ts`, `src/app/page.tsx` (banner), `src/lib/interactions.ts` (remove `addInteraction`, `removeInteraction`), `src/lib/interactions.test.ts`

**Interfaces:**
- Produces:
  - `type Tidy = { handMade: { id; source: {id,title}; target: {id,title} }[]; fieldWords: { sourceId; sourceTitle; fieldTitle }[]; wordlessNeutrinos: number }`.
  - `tidyState(sb): Promise<Tidy>` — `handMade`: approved links with `origin` `manual`, or `ai` with no matching highlight in the source note, whose source isn't a sample (`is_sample`) and isn't a field (field-sourced rows go in handMade too with source = field: turning them into words is impossible, so those are delete-only — mark `fieldSource: true`); `fieldWords`: text links whose target is a field; `wordlessNeutrinos`: neutrinos not highlighted in their parent's note.
  - `turnIntoWords(sb, ids)`: for each row, `writeNote(source, content + highlightLine("See also: ", target))`, then delete the row (the resync made a `text` row). `deleteHandMade(sb, ids)`. `unlinkFieldWords(sb)`: replaces each `nodeLink` to a field with its plain text and re-saves. `attachWordlessNeutrinos(sb)`: `ensureNeutrinoLines` on each parent.
  - Actions: `tidyStateAction`, `turnIntoWordsAction(ids)`, `deleteHandMadeAction(ids)`, `tidyTextAction()` (= unlinkFieldWords + attachWordlessNeutrinos).
  - `/tidy`: lists hand-made rows ("Pauli matrices → Born rule") with **Turn into words** (default) and **Delete** (red, asks to confirm) for all, field-sourced ones Delete only; a second section "Words pointing at fields: N will become plain text" and "N neutrinos will get a line at the end of their parent's note" with one **Tidy the text** button. Home shows a banner "Some interactions have no words — Tidy up" when `tidyState` has anything.
  - `addInteraction`/`removeInteraction` and their actions are deleted.

- [ ] **Step 1: Failing tests** (`tidy.test.ts`, fake Supabase): `tidyState` finds a manual row, a wordless ai row, a field-target text link, a wordless neutrino; skips sample rows; `turnIntoWords` leaves a highlight in the source note and no manual row; `attachWordlessNeutrinos` twice adds one line (Review Focus 5); `unlinkFieldWords` keeps the words as text.
- [ ] **Step 2: Run** `npx vitest run src/lib/tidy.test.ts src/lib/interactions.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS. e2e in `pages.spec.ts` ("tidy: turn hand-made interactions into words"): a manual row A→B made via `admin()` → home banner → /tidy → Turn into words → A's note shows "See also: B" highlighted and the banner is gone.
- [ ] **Step 5: Commit** `feat(tidy): turn hand-made interactions into words, once`.

### Task 4: Interactions summary only from the text

**Files:**
- Modify: `src/components/Interactions.tsx` (summary only), `src/components/FieldView.tsx` (no Interactions section — fields have none), `src/components/map/FieldCanvas.tsx`, `src/components/map/MapView.tsx`, `src/components/map/draw.ts` (remove the pending line), `e2e/pages.spec.ts`, `e2e/map.spec.ts`, `e2e/links.spec.ts`

**Interfaces:**
- Produces: `<Interactions nodeId initial />` → a `section` named "Interactions": heading "Interactions · N"; one row per interaction: arrow (→ out / ← in), glyph, linked title; a short line sample in the kind's colour at the row's left (`LineSample`) with **no** kind text; no origin tags, no + Add, no remove. An out row's link goes to `#${blockId}` on this screen (the block holding the words) and flashes it; an in row opens the other particle. Empty: "No interactions yet. Highlight words and choose Interact."
- Map: Shift-drag, the Interact toggle, `onInteract`, `Pending`, and the card's Shift-drag sentence are removed; plain drag/select/double-click unchanged.
- Consumes: `listInteractions` already returns `text` (the words) — add `blockId` from `links.evidence`/sync (check what `syncTextLinks` stores; if the block id isn't stored, store it in `evidence` JSON or a `block_id` read from `extractLinks`; ledger the choice).

- [ ] **Step 1: Failing e2e:** `pages.spec.ts` "interactions: add by hand…" is replaced by "interactions: the summary follows the text" — link words in A to B → A shows "→ B", B shows "← A", no "by hand", no "Strong"/"Electromagnetic" text, no "+ Add". `map.spec.ts` "shift-drag makes an interaction" is replaced by "shift-drag no longer makes an interaction" (data-edges unchanged after a Shift-drag).
- [ ] **Step 2: Run** those tests — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx playwright test e2e/pages.spec.ts e2e/map.spec.ts e2e/links.spec.ts` and `npx vitest run src/components src/lib/map` — PASS.
- [ ] **Step 5: Commit** `feat(interactions): only words make interactions; the summary is colour-coded`.

### Task 5: Interact — search or create

**Files:**
- Modify: `src/components/editor/link-toolbar.tsx` (button "Interact"), `src/components/editor/link-picker.tsx` → `InteractPicker` (same file), `src/components/editor/link-picker.test.tsx`, `src/components/editor/NoteEditor.tsx` (new `here` prop), `src/lib/notes.ts` (`searchLinkTargets` leaves fields out), `src/lib/notes.test.ts`, `src/app/node/[id]/page.tsx`, `e2e/links.spec.ts`

**Interfaces:**
- Produces:
  - `type Here = { id: string; kind: ParticleKind; fieldId: string; hadronId: string | null; neutrinoParentId: string }` — `neutrinoParentId` is `id`, except in a peek, where it is the peeked neutrino's parent.
  - `InteractPicker({ initialQuery, here, search, onPick, onClose, style })` — dialog "Interact"; search results as today (fields excluded). When no result's title equals the query (case-insensitive), a "Create “{query}”" group with buttons **Neutrino**, **Lepton**, **Quark…**. Quark… shows a second step: hadron search (this particle's own hadron first, then matches) and, when no hadron's title equals the typed text, **New hadron “{text}”**. On create, calls `createParticleAction` (twice for new hadron + quark) and then `onPick` with the new target.
  - `NoteEditor` prop `here: Here`.

- [ ] **Step 1: Failing tests:** `link-picker.test.tsx` — with no exact match the three create buttons show; with an exact match they don't; Quark… → shows own hadron first; typing an existing hadron's name lists it and still offers New hadron only when no exact match (Review Focus 3). `notes.test.ts` — `searchLinkTargets` never returns a field.
- [ ] **Step 2: Run** `npx vitest run src/components/editor/link-picker.test.tsx src/lib/notes.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS. e2e in `links.spec.ts` ("interact can create a quark in a new hadron"): select words → Interact → type a new name → Quark… → New hadron "X" → the words are highlighted, the new quark sits in hadron X in the sidebar.
- [ ] **Step 5: Commit** `feat(interact): highlight words to interact, or create the particle on the spot`.

### Task 6: Neutrinos in the text and the side peek

**Files:**
- Create: `src/components/NeutrinoPeek.tsx`
- Modify: `src/components/editor/node-link.tsx` (target kinds), `src/components/editor/NoteEditor.tsx` (`/neutrino`), `src/lib/links.ts` (`existingTargets`), `src/app/node/[id]/page.tsx` (redirect, peek, wordless-neutrino lines on open), `src/app/actions.ts` (`peekAction`), `src/app/globals.css` (`.gauge-neutrino`), `e2e/pages.spec.ts`
- Delete: `src/components/QuickNeutrinos.tsx` and its e2e

**Interfaces:**
- Produces:
  - `existingTargets(sb, content): Promise<Record<string, { level: NodeLevel }>>` replaces `existingTargetIds`; `ExistingPagesContext` holds that record. A `nodeLink` whose target is `detail` renders `.gauge-neutrino` (soft highlight background, both themes) and its click calls `PeekContext.open(id)` instead of navigating; a missing target stays struck through (Review Focus 2).
  - `PeekContext = createContext<{ open(id: string): void } | null>` provided by the particle screen.
  - `peekAction(id)` → `{ node: {id,title,symbol,parent_id}, page: Note, interactions: Interaction[], existing: Record<…>, here: Here }`.
  - `<NeutrinoPeek id onClose />`: a right-side panel (`role="dialog"`, `aria-label="{title}"`): kind line "Neutrino", `NodeTitle` (name + symbol), `Interactions`, `NoteEditor` for its note with `here.neutrinoParentId` = its parent; Esc/✕ closes; URL `?peek={id}` kept in sync with `router.replace`.
  - `NodeView`: a `detail` → `redirect(`/node/${parent_id}?peek=${id}`)`; on open, `ensureNeutrinoLines` for this particle's neutrino children → `writeNote` if changed (Review Focus 1).
  - `/neutrino` slash item (all notes): opens a small name box at the cursor (reuse the picker's input style, `aria-label="New neutrino name"`); Enter → `createParticleAction({ kind: "neutrino", parentId: here.neutrinoParentId })` → insert `nodeLink` with the name.

- [ ] **Step 1: Failing e2e** ("neutrinos live in the text"): on quark Q type "see " then `/neutrino` "2x2 determinant" Enter → the words appear highlighted; click → peek opens with title "2x2 determinant", type in its note, close, reopen → text kept; `/node/{neutrinoId}` lands on Q with the peek open; same for a neutrino under a hadron (Review Focus 4); delete the highlighted words, reload → a line with the neutrino's name is back at the end (Review Focus 1). A highlight to a deleted particle shows struck through.
- [ ] **Step 2: Run** `npx playwright test e2e/pages.spec.ts -g "neutrinos live"` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** it and `npx vitest run src/lib src/components/editor` — PASS.
- [ ] **Step 5: Commit** `feat(neutrinos): highlighted in the text, opened in a side peek`.

### Task 7: Quarks as page blocks in their hadron

**Files:**
- Create: `src/components/editor/particle-page.tsx`
- Modify: `src/components/editor/schema.tsx`, `src/components/editor/NoteEditor.tsx` (`/quark` on hadrons), `src/app/node/[id]/page.tsx` (hadron: `ensureQuarkBlocks` on open; pass quark info), `e2e/pages.spec.ts`

**Interfaces:**
- Produces:
  - Block spec `particlePage` `{ nodeId }`, `content: "none"`: renders the quark glyph, title and `SymbolTex` from `ParticlesContext` (`Record<id, {title, symbol, kind}>` provided by the screen); click → `/node/{nodeId}`; unknown id → muted "Missing particle".
  - Hadron `NodeView`: `ensureQuarkBlocks(page.content, quarkIds)` → `writeNote` if changed, before rendering the editor.
  - `/quark` slash item only when `here.kind === "hadron"`: name box → `createParticleAction({ kind: "quark", parentId: here.id })` → insert `pageBlock(id)` at the cursor; `ParticlesContext` gains the new quark.

- [ ] **Step 1: Failing e2e** ("a hadron holds its quarks as blocks"): a hadron with quarks A and B opened → two blocks, click A → A's screen; `/quark` "C" Enter → block C appears where typed and C is in the sidebar under the hadron; delete block B, reload → B's block is back at the end; Deconfine A → back on the hadron, A's block is gone.
- [ ] **Step 2: Run** `npx playwright test e2e/pages.spec.ts -g "holds its quarks"` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(hadrons): quarks are page blocks inside their hadron`.

### Task 8: Samples from words

**Files:**
- Modify: `src/lib/samples.ts`, `src/lib/samples.test.ts`, `src/components/FieldCards.tsx` (`SampleControls` hint)

**Interfaces:**
- Produces: `SAMPLE.nodes[].text` becomes `Seg[]` where `Seg = string | { to: string }` (`{to: key}` = highlighted words showing the target's title, or `{ to, words }` for other words); every former `SAMPLE.links` pair becomes a highlight in the source's text, neutrinos appear highlighted in their parent's text (e.g. "…the eigenvalues of a {2x2 determinant}…"), hadron notes get `pageBlock`s for their quarks; `SAMPLE.links` is removed. `loadSamples` writes notes then calls `syncTextLinks` per note (no `links` inserts). `hasOldSamples(sb)`: samples loaded and any `origin 'manual'` row from a sample → `SampleControls` says "The samples have changed: Remove samples, then Load samples to get the new ones."
- [ ] **Step 1: Failing tests** (`samples.test.ts`): every link the samples make has a highlight in the source text (no link rows inserted directly); every sample neutrino is highlighted in its parent's text; every sample hadron's text has a page block per quark; `hasOldSamples` true for a manual sample row.
- [ ] **Step 2: Run** `npx vitest run src/lib/samples.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(samples): every sample interaction comes from words`.

### Task 9: Whole-app check

- [ ] **Step 1:** `npm run lint && npm test && npm run build && npm run e2e` — all pass (e2e reuses the running dev server).
- [ ] **Step 2:** Two screenshots (light): a quark with a neutrino highlight and the peek open; a hadron with quark blocks. Fix what is wrong; commit.
- [ ] **Step 3:** Final whole-branch review by a fresh opus subagent; fix Critical/Important test-first; ask the user before merging.
