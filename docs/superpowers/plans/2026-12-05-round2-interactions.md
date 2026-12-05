# Round 2 — Interactions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the user make interactions by hand — from an Interactions list on every particle and by Shift-dragging on the map — and create particles by double-clicking the map, without a text save ever deleting a hand-made interaction.

**Architecture:** Every interaction is a `links` row; `origin` (`text` | `manual` | `ai`, added in round 1's migration) says where it came from. Saving a particle's text only ever adds/removes its own `origin = 'text'` rows. The interaction *kind* (strong / EM / weak / Higgs) is always derived from the two particles' kinds. Interactions have **no meanings** (user's decision): text links keep the `mentions` link type, hand-made ones use `related`; neither name is ever shown.

**Tech Stack:** Next.js 16 (app router, server actions), React 19, BlockNote, Supabase, Vitest (+ PGlite db tests, fake Supabase), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-particles-and-interactions-design.md` (goal 3 "map double-click", goal 4 as revised in round 2; round 2 in "Order of work").

## Global Constraints

- No migration: `links.origin` already exists; link types `mentions` and `related` already exist.
- No meaning words anywhere in the UI (mentions, prerequisite, derived, uses, example, related).
- The interaction kind is never chosen; two quarks in one hadron are always strong.
- Vocabulary (test/vocabulary.test.ts): no "topic", "concept", "detail", "page" in UI text.
- Saving text never deletes an `origin` `manual` or `ai` row.
- Plain drag on the map keeps moving particles; Shift-drag (or the Interact mode button) makes an interaction. Double-click on a particle still opens it.
- Every server action calls `requireOwner`.

## Review Focus

1. A particle whose text links to X *and* which has a hand-made interaction to X → saving the text keeps the hand-made row and does not duplicate it; the list shows both ("in text", "by hand"). Test in Task 1.
2. Removing words that carried a link removes only that text interaction. e2e in Task 3.
3. Shift-drag released on empty space, on the same particle, or on a particle hidden at this scale → nothing is created, the preview line disappears. Test in Task 4.
4. Double-click at the "Fields" scale, where field regions aren't drawn → creates a field only on empty space (never on a field point). Test in Task 5.
5. A particle created on the map appears where it was double-clicked after the map refreshes, without the other particles jumping. Test in Task 5.

---

### Task 1: Text sync that never touches hand-made interactions

**Files:**
- Modify: `src/lib/links.ts` (`syncMentionLinks` → `syncTextLinks`), `src/lib/links.test.ts`, `src/lib/notes.ts`, `src/lib/fields.ts` (call site), `test/db/pages.test.ts`

**Interfaces:**
- Produces: `syncTextLinks(sb, sourceId, links: ExtractedLink[]): Promise<void>` — wanted = one per target (first occurrence wins), type `mentions`. Reads the source's `mentions` rows. Rows with `origin = 'text'` not wanted → deleted. For each wanted target: a `text` row → update evidence; a `suggested` row → `status 'approved', origin 'text'`, evidence; an approved `manual`/`ai` `mentions` row (old data) → left alone; else insert `{status 'approved', origin 'text', evidence}`.
- `syncMentionLinks` is removed; `deleteLegacyFieldNote` calls `syncTextLinks(sb, fieldId, [])`.

- [ ] **Step 1: Failing tests** in `links.test.ts` (fake Supabase): a save inserts `origin 'text'`; re-saving without the link deletes only the `text` row while an approved `manual` `mentions` row from the same source to another target survives; an approved `manual` `mentions` row to the same target is left as is and nothing is inserted; a `suggested` row becomes approved with origin `text`. In `test/db/pages.test.ts`: with a `manual` `related` row A→B present, saving A's text that links B twice keeps exactly one `text` row and the manual row.
- [ ] **Step 2: Run** `npx vitest run src/lib/links.test.ts test/db/pages.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same, then `npx vitest run` — PASS.
- [ ] **Step 5: Commit** `feat(links): text sync never touches hand-made interactions`.

### Task 2: Interactions data

**Files:**
- Create: `src/lib/interactions.ts`, `src/lib/interactions.test.ts`
- Modify: `src/lib/particles.ts` (+ `interactionOf`, `InteractionKind`, `INTERACTION_LABEL`), `src/lib/particles.test.ts`, `src/lib/map/physics.ts` (`interactionKind` delegates; re-exports the type), `src/app/actions.ts`

**Interfaces:**
- Produces:
  - `interactionOf(a: { kind: ParticleKind; parent_id: string | null }, b): InteractionKind` — `higgs` field–field; `weak` if either is a neutrino; `strong` two quarks with the same parent; else `em`. `INTERACTION_LABEL = { strong: "Strong", em: "Electromagnetic", weak: "Weak", higgs: "Higgs" }`.
  - `type Interaction = { id: string; other: { id: string; title: string; kind: ParticleKind }; direction: "out" | "in"; origin: "text" | "manual" | "ai"; kind: InteractionKind; text: string | null }`
  - `listInteractions(sb, nodeId): Promise<Interaction[]>` — approved rows both directions, any link type; sorted strong, em, weak, higgs then title; rows whose other end is gone are skipped.
  - `addInteraction(sb, { sourceId, targetId }): Promise<void>` — type `related`, `origin 'manual'`, `status 'approved'`. Errors (exact copy): self → "A particle can’t interact with itself"; any approved row between the two (either direction, any origin) → "These two already interact"; a missing end → "That particle no longer exists".
  - `removeInteraction(sb, id): Promise<void>` — `manual`/`ai` rows only; a `text` row → "This one comes from the text — remove the link there".
  - Actions: `addInteractionAction(sourceId, targetId)` and `removeInteractionAction(id)` (revalidate `/map` and both particles' paths).

- [ ] **Step 1: Failing tests:** `interactionOf` table (field–field higgs; quark–quark same hadron strong; quarks in different hadrons em; lepton–neutrino weak; hadron–lepton em); `listInteractions` returns both directions with kind, origin and text; `addInteraction` refusals with the exact messages; `removeInteraction` refuses `text`, deletes `manual`. `physics.test.ts` stays green.
- [ ] **Step 2: Run** `npx vitest run src/lib/interactions.test.ts src/lib/particles.test.ts src/lib/map/physics.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(interactions): list, add and remove interactions; one rule for their kind`.

### Task 3: The Interactions section

**Files:**
- Create: `src/components/Interactions.tsx`
- Modify: `src/app/node/[id]/page.tsx` (replace `Backlinks`; pass `listInteractions`), `src/components/FieldView.tsx` (same section), `src/lib/notes.ts` (remove `listBacklinks`), `src/lib/notes.test.ts`, `src/components/editor/link-picker.tsx` (result rows show the kind word, not the database level), `e2e/pages.spec.ts`, `e2e/links.spec.ts`
- Delete: `src/components/Backlinks.tsx`

**Interfaces:**
- Consumes: Task 2; `searchLinkTargetsAction`; `ParticleGlyph`; the map's line samples (`LineSample` moves from MapView to `src/components/map/LineSample.tsx`).
- Produces: `<Interactions nodeId initial: Interaction[] />` — `section` named "Interactions": heading with count; rows grouped by kind (line sample + kind name); each row: arrow (→ out, ← in), the other particle's glyph + linked title, origin tag ("in text" with the quoted words as its `title`, "by hand", "suggested by AI"), and a remove button `aria-label="Remove interaction with {title}"` for manual/ai rows. **+ Add** opens an inline search (particles, not itself) — choosing one adds it; errors inline (`role="alert"`). Empty: "No interactions yet."

- [ ] **Step 1: Failing e2e** in `pages.spec.ts` ("interactions: add by hand, see both ends, remove"): on A, + Add → B → row "→ B · by hand"; on B row "← A"; back on A remove → gone after reload. `links.spec.ts`: read the Interactions section instead of `backlinks`; after deleting the linked words, A→B "in text" is gone but a hand-made A→B added earlier is still listed.
- [ ] **Step 2: Run** `npx playwright test e2e/pages.spec.ts e2e/links.spec.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same and `npx vitest run` — PASS.
- [ ] **Step 5: Commit** `feat(ui): every particle lists its interactions, with + Add`.

### Task 4: Shift-drag to interact on the map

**Files:**
- Modify: `src/components/map/FieldCanvas.tsx`, `src/components/map/draw.ts`, `src/components/map/MapView.tsx`, `e2e/map.spec.ts`

**Interfaces:**
- Consumes: `interactionOf`, `addInteractionAction`, `feynPoints`/`SHAPE_OF`.
- Produces:
  - `FieldCanvas` props `interactMode: boolean`, `onInteract(sourceId, targetId)`. Pointer-down on a particle with Shift (or `interactMode`) starts gesture `"interact"`; `DrawState.pending = { from, x, y, to: string | null }` draws a dashed line from the source to the pointer, snapping to and drawn in the derived kind's line shape when over another visible particle. Release on a different visible particle → `onInteract`; else nothing. Cursor crosshair.
  - `FieldCanvasHandle.screenOf(id): { x: number; y: number } | null`.
  - MapView: an **Interact** toggle in the Scale panel (`aria-pressed`); `onInteract` calls `addInteractionAction`, then `router.refresh()`; a small status line ("Strong interaction added" / the error) in `role="status"` for 3 s.
  - Test hook (only when `process.env.NODE_ENV !== "production"`): `window.__gaugeMap = { screenOf(id), placeAt(sx, sy) }`.

- [ ] **Step 1: Failing e2e** in `map.spec.ts` ("shift-drag makes an interaction"): two unlinked quarks in one hadron; at the Particles scale Shift-drag from one to the other → status "Strong interaction added", `data-interactions` grows by 1, and the first quark's screen lists it. A Shift-drag released on empty space adds nothing. Plain drag still moves (existing test).
- [ ] **Step 2: Run** `npx playwright test e2e/map.spec.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** it and `npx vitest run` — PASS.
- [ ] **Step 5: Commit** `feat(map): shift-drag between particles to make an interaction`.

### Task 5: Double-click the map to create

**Files:**
- Create: `src/lib/map/place.ts`, `src/lib/map/place.test.ts`
- Modify: `src/components/map/FieldCanvas.tsx`, `src/components/map/MapView.tsx`, `e2e/map.spec.ts`

**Interfaces:**
- Produces:
  - `placeAt(scene: Scene, x: number, y: number): { parent: { id: string; title: string; kind: ParticleKind } | null; kinds: ParticleKind[]; defaultKind: ParticleKind }` — inside a hadron's circle → hadron, `[quark]`; else inside a field region → field, `[hadron, lepton]` (default hadron); else no parent, `[field]`. No regions at depth 0 → always field.
  - FieldCanvas `onCreateAt(x, y)` on double-click where nothing is hit; a hit still opens.
  - MapView: `CreateParticleBox` from `placeAt` with `at = {x, y}`; on done `router.refresh()`. The selected-particle card gains "+ {Kind}" buttons from `kindsUnder(kind)` (at = just outside the particle).
  - Positions merge on `nodes` change: existing positions kept; a new pinned node uses its saved x/y; others from `layoutGraph`.

- [ ] **Step 1: Failing tests:** `place.test.ts` — inside a hadron, inside a region outside hadrons, outside everything, depth 0; a hadron inside a region wins. e2e "double-click creates where you click": at the Hadrons scale, find (via `__gaugeMap.placeAt`) a point in a test field's region outside its hadrons, double-click → "New hadron in {field}" → Add → one more particle, `screenOf(newId)` within 30 px of the click, and another particle's `screenOf` unchanged.
- [ ] **Step 2: Run** `npx vitest run src/lib/map/place.test.ts`, `npx playwright test e2e/map.spec.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(map): double-click to create a particle where you click`.

### Task 6: Whole-app check

- [ ] **Step 1:** `npm run lint && npm test && npm run build && npm run e2e` — all pass.
- [ ] **Step 2:** Screenshot a quark's Interactions section, a Shift-drag preview, and the double-click box, in both themes; fix what is wrong; commit.
- [ ] **Step 3:** Final whole-branch review by a fresh reviewer (opus); fix Critical/Important with a failing test first.
