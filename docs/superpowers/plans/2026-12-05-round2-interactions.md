# Round 2 — Interactions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the user make interactions by hand — from words in a particle (with a meaning), from an Interactions list on every particle, and by Shift-dragging on the map — and create particles by double-clicking the map, without a page save ever deleting a hand-made interaction.

**Architecture:** Every interaction is a `links` row; `origin` (`text` | `manual` | `ai`, added in round 1's migration) says where it came from. Saving a particle's text only ever adds/removes its own `origin = 'text'` rows. The interaction *kind* (strong / EM / weak / Higgs) is always derived from the two particles' kinds; the user only picks a *meaning* (a `link_types` name). One small pure module decides kinds and map placement so the editor, the list and the map agree.

**Tech Stack:** Next.js 16 (app router, server actions), React 19, BlockNote, Supabase, Vitest (+ PGlite db tests, fake Supabase), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-particles-and-interactions-design.md` (goal 3 "map double-click", goal 4 "Create interactions by hand"; round 2 in "Order of work").

## Global Constraints

- No migration: `links.origin` and the six meanings already exist (`mentions`, `prerequisite_of`, `derived_from`, `uses`, `example_of`, `related`).
- Meaning labels shown to the user: mentions · prerequisite of · derived from · uses · example of · related to. Default `related` for map and list interactions, `mentions` for text links.
- The interaction kind is never chosen; two quarks in one hadron are always strong.
- Vocabulary (test/vocabulary.test.ts): no "topic", "concept", "detail", "page" in UI text.
- Saving text never deletes an `origin` `manual` or `ai` row.
- Plain drag on the map keeps moving particles; Shift-drag (or the Interact mode button) makes an interaction.
- Every server action calls `requireOwner`.

## Decision taken in this plan (needs the user's nod at handoff)

The spec says double-clicking *on a quark or lepton* creates a neutrino, but double-click on a particle already **opens** it and the e2e suite relies on that. This plan keeps double-click-to-open and gives the selected-particle card on the map a **"+ Neutrino"** button (and "+ Quark" on a hadron, "+ Hadron/Lepton" on a field) instead. Double-click on empty space / inside a field region / inside a hadron creates as the spec says.

## Review Focus

1. A particle whose text links to X *and* which has a hand-made interaction to X with the same meaning → saving the text must not delete or duplicate the hand-made row (unique `(source, target, type)`). Test in Task 1.
2. Removing words that carried a link removes only that text interaction; the Interactions list then shows the hand-made one still there. e2e in Task 4.
3. Shift-drag released on empty space, on the same particle, or on a particle hidden at this scale → nothing is created, the preview line disappears. Test in Task 5.
4. Double-click on the map at the "Fields" scale, where field regions aren't drawn → still creates a field only on truly empty space (not on a field point). Test in Task 6.
5. A particle created on the map appears where it was double-clicked after the map refreshes, without the other particles jumping. Test in Task 6.

---

### Task 1: Meanings and origin-aware text sync

**Files:**
- Create: `src/lib/meanings.ts`, `src/lib/meanings.test.ts`
- Modify: `src/lib/links.ts` (`extractLinks` returns `meaning`; `syncMentionLinks` → `syncTextLinks`), `src/lib/links.test.ts`, `src/lib/notes.ts`, `src/lib/fields.ts` (call site), `src/lib/ai/suggest.ts` (no change in behaviour; accepting still goes through `saveNote`), `test/db/pages.test.ts` (db-level case)

**Interfaces:**
- Produces:
  - `MEANINGS: readonly { name: Meaning; label: string }[]` in order mentions, prerequisite_of, derived_from, uses, example_of, related; `type Meaning`; `meaningLabel(name: string): string` (unknown → the name with `_` → space).
  - `ExtractedLink` gains `meaning: Meaning` (from the `nodeLink` prop `meaning`, default `"mentions"`).
  - `syncTextLinks(sb, sourceId, links: ExtractedLink[]): Promise<void>` — wanted rows are keyed by (target, meaning), first occurrence wins. Reads the source's rows with `origin = 'text'` (any type) and its `suggested` rows. Deletes `text` rows not wanted. For each wanted key: an existing `text` row → update evidence; a `suggested` row with the same target and type → `status 'approved', origin 'text'`, evidence; an approved `manual`/`ai` row with the same (target, type) → leave it alone (no insert); else insert `{status: 'approved', origin: 'text', evidence}`.
- `syncMentionLinks` is removed; `deleteLegacyFieldNote` calls `syncTextLinks(sb, fieldId, [])`.

- [ ] **Step 1: Failing tests** in `links.test.ts` (fake Supabase): a link mark with `meaning: "uses"` yields a `uses` row with origin `text`; re-saving without it deletes only that row while a `manual` row from the same source survives; a text link duplicating an existing `manual` (same target and type) inserts nothing and leaves the manual row; a `suggested` `mentions` row becomes approved with origin `text` when the text links the same target. `extractLinks` defaults meaning to `mentions`. In `test/db/pages.test.ts`: saving a note through `saveNote` twice with a manual row present keeps exactly one row per (source, target, type) (catches the unique constraint).
- [ ] **Step 2: Run** `npx vitest run src/lib/links.test.ts src/lib/meanings.test.ts test/db/pages.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same, then `npx vitest run` — PASS.
- [ ] **Step 5: Commit** `feat(links): meanings, and text sync that never touches hand-made interactions`.

### Task 2: Interactions data

**Files:**
- Create: `src/lib/interactions.ts`, `src/lib/interactions.test.ts`
- Modify: `src/lib/particles.ts` (+ `interactionOf`), `src/lib/particles.test.ts`, `src/lib/map/physics.ts` (`interactionKind` delegates to `interactionOf`), `src/app/actions.ts`

**Interfaces:**
- Produces:
  - `interactionOf(a: { kind: ParticleKind; parent_id: string | null }, b: same): InteractionKind` — the same rules as the map (`higgs` field–field; `weak` if either is a neutrino; `strong` two quarks with the same parent; else `em`). `InteractionKind` moves to `particles.ts` and is re-exported from `physics.ts`.
  - `type Interaction = { id: string; other: { id: string; title: string; kind: ParticleKind }; direction: "out" | "in"; meaning: string; origin: "text" | "manual" | "ai"; kind: InteractionKind; text: string | null }`
  - `listInteractions(sb, nodeId): Promise<Interaction[]>` — approved rows in both directions, sorted strong, em, weak, higgs then by title; deleted ends skipped.
  - `addInteraction(sb, { sourceId, targetId, meaning }): Promise<Interaction>` — `origin 'manual'`, `status 'approved'`. Errors (exact copy): self → "A particle can’t interact with itself"; an approved row with the same (source, target, meaning) → "These already interact that way"; unknown meaning → "Unknown meaning".
  - `removeInteraction(sb, id): Promise<void>` — only `manual` and `ai` rows; a `text` row → "This one comes from the text — remove the link there".
  - Actions: `listInteractionsAction(nodeId)`, `addInteractionAction(input)` (revalidates `/node/{source}`, `/node/{target}`, `/map`), `removeInteractionAction(id, nodeId)`.

- [ ] **Step 1: Failing tests:** `interactionOf` table (field–field higgs, quark–quark same hadron strong, different hadrons em, lepton–neutrino weak, hadron–lepton em); `listInteractions` both directions with kind, meaning, origin and text evidence; `addInteraction` refusals with the exact messages; `removeInteraction` refuses `text`, deletes `manual`. Existing `physics.test.ts` stays green.
- [ ] **Step 2: Run** `npx vitest run src/lib/interactions.test.ts src/lib/particles.test.ts src/lib/map/physics.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(interactions): list, add and remove interactions; one rule for their kind`.

### Task 3: The Interactions section

**Files:**
- Create: `src/components/Interactions.tsx`, `src/components/MeaningChips.tsx`
- Modify: `src/app/node/[id]/page.tsx` (replace `Backlinks`), `src/lib/notes.ts` (remove `listBacklinks`), `src/lib/notes.test.ts`, `e2e/pages.spec.ts`, `e2e/links.spec.ts` (uses of `data-testid="backlinks"`)
- Delete: `src/components/Backlinks.tsx`

**Interfaces:**
- Consumes: Task 2's actions and `Interaction`; `searchLinkTargetsAction`; `ParticleGlyph`.
- Produces:
  - `<MeaningChips value onChange />` — `role="radiogroup"` named "Meaning", one radio per `MEANINGS` label.
  - `<Interactions nodeId nodeTitle initial: Interaction[] />` — a section named "Interactions" under the title: heading with count; rows grouped by kind (small line sample per kind as on the map key, kind name), each row: arrow (→ out, ← in), other particle's glyph + linked title, meaning label, origin tag ("in text" with the quoted words as `title`, "by hand", "suggested by AI"), and a remove button (`aria-label="Remove interaction with {title}"`) for manual/ai rows only. **+ Add** opens an inline picker (search particles, excluding itself) then `MeaningChips` (default related) and **Add interaction**; errors inline (`role="alert"`). Empty state: "No interactions yet."
- Fields' screen (`FieldView`) gets the same section (fields have Higgs interactions).

- [ ] **Step 1: Failing e2e** in `pages.spec.ts` ("interactions: add by hand, see both ends, remove"): on particle A, + Add → pick B → choose "uses" → row "→ B · uses · by hand"; open B → row "← A · uses"; back on A remove it → gone after reload. Update `links.spec.ts` to read the Interactions section instead of `backlinks`.
- [ ] **Step 2: Run** `npx playwright test e2e/pages.spec.ts -g interactions` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx playwright test e2e/pages.spec.ts e2e/links.spec.ts` and `npx vitest run` — PASS.
- [ ] **Step 5: Commit** `feat(ui): every particle lists its interactions, with + Add`.

### Task 4: A meaning for "↗ Link"

**Files:**
- Modify: `src/components/editor/node-link.tsx` (prop `meaning`, default `"mentions"`; `title` attribute shows the meaning label), `src/components/editor/link-picker.tsx` (second step: `MeaningChips`, default mentions, **Link** button; Enter on the first step picks the first result and moves to the meaning step; Enter on the meaning step confirms; the result row shows the kind word, not the database level), `src/components/editor/NoteEditor.tsx` (insert with `meaning`), `src/components/editor/link-picker.test.tsx`, `e2e/links.spec.ts`

**Interfaces:**
- Consumes: `MeaningChips`, `meaningLabel`, Task 1's `extractLinks(…).meaning`.
- `LinkPicker`'s `onPick(target, meaning)`.

- [ ] **Step 1: Failing tests:** `link-picker.test.tsx` — picking a result shows the "Meaning" radio group with "mentions" checked; choosing "derived from" and **Link** calls `onPick(target, "derived_from")`; result rows never show "topic/concept/detail". e2e in `links.spec.ts` ("a text link carries its meaning; removing the words removes only it"): select words in A, ↗ Link → B → "derived from" → A's Interactions shows "→ B · derived from · in text"; add a hand-made "related" A→B; delete the linked words; after save both lists show only the hand-made one.
- [ ] **Step 2: Run** `npx vitest run src/components/editor/link-picker.test.tsx` and `npx playwright test e2e/links.spec.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(editor): choose what a text link means`.

### Task 5: Shift-drag to interact on the map

**Files:**
- Create: `src/components/map/MeaningBox.tsx`
- Modify: `src/components/map/FieldCanvas.tsx`, `src/components/map/draw.ts`, `src/components/map/MapView.tsx`, `e2e/map.spec.ts`

**Interfaces:**
- Consumes: `interactionOf`, `addInteractionAction`, `MeaningChips`, `feynPoints`/`SHAPE_OF` (preview line).
- Produces:
  - `FieldCanvas` props: `interactMode: boolean`; `onInteract(sourceId: string, targetId: string): void`. A pointer-down on a particle with Shift held (or `interactMode`) starts gesture mode `"interact"`; while moving, `DrawState.pending = { from: id, x, y, to: id | null }` draws a dashed preview from the source to the pointer, snapping to and drawn in the derived kind's line shape when over another visible particle. Release over a different visible particle → `onInteract`; anywhere else → nothing. Cursor: crosshair.
  - `FieldCanvasHandle.screenOf(id): { x: number; y: number } | null` (canvas pixels) — used by MapView's test hook.
  - MapView: an **Interact** toggle button in the Scale panel (`aria-pressed`), and `<MeaningBox source target kind onDone />` — `role="dialog"` named "New {kind label} interaction", "{A} → {B}", `MeaningChips` (default related), **Add**; on success `router.refresh()` so the new line draws.
  - Test hook (only when `process.env.NODE_ENV !== "production"`): `window.__gaugeMap = { screenOf(id), placeAt(sx, sy) }` (placeAt from Task 6), set and cleared by MapView.

- [ ] **Step 1: Failing e2e** in `map.spec.ts` ("shift-drag makes an interaction"): two quarks in one hadron (no link between them); at the Particles scale, Shift-drag from one (`__gaugeMap.screenOf`) to the other → dialog "New strong interaction" → Add → `data-interactions` on the map increases by 1 and the first quark's screen lists it. A Shift-drag released on empty space opens no dialog. A plain drag still moves the particle (existing test stays green).
- [ ] **Step 2: Run** `npx playwright test e2e/map.spec.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx playwright test e2e/map.spec.ts`, `npx vitest run` — PASS.
- [ ] **Step 5: Commit** `feat(map): shift-drag between particles to make an interaction`.

### Task 6: Double-click the map to create

**Files:**
- Create: `src/lib/map/place.ts`, `src/lib/map/place.test.ts`
- Modify: `src/components/map/FieldCanvas.tsx` (double-click on empty space → `onCreateAt(wx, wy)`), `src/components/map/MapView.tsx` (box, selected card buttons, positions merge), `e2e/map.spec.ts`

**Interfaces:**
- Consumes: `Scene` (`regions` = field regions with `radius`, hadron nodes with `radius`), `kindsUnder`, `CreateParticleBox` (`at`), `createParticle` pins x/y.
- Produces:
  - `placeAt(scene: Scene, x: number, y: number): { parent: { id; title; kind } | null; kinds: ParticleKind[]; defaultKind: ParticleKind }` — inside a hadron's circle → that hadron, `[quark]`; else inside a field region → that field, `[hadron, lepton]`, default hadron; else → no parent, `[field]`. At depth 0 (no regions) it is always a field.
  - FieldCanvas: `onCreateAt(x, y)` fires on double-click where `hitTest` finds nothing; double-click on a particle still opens it.
  - MapView: `CreateParticleBox` with `placeAt`'s result and `at = {x, y}`; on done `router.refresh()`. The selected-particle card gains "+ {Kind}" buttons from `kindsUnder(kind)` (at = a point just outside the particle).
  - Positions merge: when `nodes` changes, existing positions are kept, a pinned new node uses its saved x/y, others get `layoutGraph` positions — nothing already on screen moves.

- [ ] **Step 1: Failing tests:** `place.test.ts` — points inside a hadron, inside a field region outside hadrons, outside everything, and at depth 0 give the three answers; a point inside a hadron that is inside a region picks the hadron. e2e in `map.spec.ts` ("double-click creates where you click"): at the Hadrons scale, find a point inside a test field's region but outside its hadrons with `__gaugeMap.placeAt`, double-click → dialog "New hadron in {field}" → name → Add → the map shows one more particle and `screenOf(newId)` is within 30 px of the click; double-click on an existing particle still opens it (existing test).
- [ ] **Step 2: Run** `npx vitest run src/lib/map/place.test.ts` and `npx playwright test e2e/map.spec.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(map): double-click to create a particle where you click`.

### Task 7: Whole-app check

- [ ] **Step 1:** `npm run lint && npm test && npm run build && npm run e2e` — all pass.
- [ ] **Step 2:** Screenshot a quark's Interactions section, the ↗ Link meaning step, a Shift-drag preview and the MeaningBox, and a map double-click box, in both themes; fix what is wrong; commit.
- [ ] **Step 3:** Final whole-branch review by a fresh reviewer (opus); fix Critical/Important with a failing test first.
