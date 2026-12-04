# Round 1 — Foundations and names Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Gauge speaks physics everywhere (Field, Hadron, Quark, Lepton, Neutrino, "particle"), fields become folders that hold particles, particles are created through one box (sidebar, field screen, home, ⌘K), the home page gets a fuller New field form, and a removable sample universe showcases it all.

**Architecture:** One migration adds every column the three rounds need. A small pure module maps database levels to particle kinds and words. UI components are reworded and reorganised around it; the field route renders a folder view instead of the editor. A client command palette lives in the root layout. Sample data is a pure data file plus load/remove functions keyed on `is_sample`.

**Tech Stack:** Next.js 16, React 19, TypeScript, Tailwind 4, Supabase/Postgres, Vitest (+ PGlite), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-particles-and-interactions-design.md` (round 1 = "Foundations and names").

## Global Constraints

- Read the relevant guide in `node_modules/next/dist/docs/` before Next.js code (AGENTS.md).
- Words the user sees: Field, Hadron, Quark, Lepton, Neutrino; generic **particle**. Never "topic", "concept", "detail" or "page" in UI text, labels, placeholders or messages. Database level names stay.
- Kinds allowed under a parent: none → Field; field → Hadron, Lepton; topic (hadron) → Quark; concept (quark or lepton) → Neutrino; detail → none.
- Field colours offered: the 8 of `FIELD_COLOURS[theme]` plus "Auto" (null = palette by position).
- No new runtime dependencies. Light surface for pages stays (`AppShell` / `.light-surface`).
- Deleting a field's old notes only after the user confirms on that field's screen.
- Migrations are written and tested locally; pushing to the Supabase project needs the user's OK.

## Review Focus

1. A field that still has an old note with files → the field screen lists them and deletes only after Confirm; files are released (shared files handed over), not orphaned. Test in Task 5.
2. Creating a particle under a parent that changed meanwhile (e.g. the hadron was deleted) → a clear error in the box, no crash. Test in Task 3.
3. Loading samples twice, or removing when none are loaded → no duplicates, no error. Test in Task 8.
4. ⌘K while typing inside the editor → opens the palette without inserting "k"; Escape closes and returns focus. e2e in Task 6.
5. Very long names and descriptions → truncate in sidebar and cards, wrap on the field screen; description capped at 500 characters (DB check). Tests in Tasks 1 and 5.

---

### Task 1: One migration for all three rounds

**Files:**
- Create: `supabase/migrations/0006_particles.sql`
- Modify: `src/lib/types.ts` (GraphNode), `test/db/schema.test.ts`

**Interfaces:**
- Produces columns — `nodes`: `description text check (length(description) <= 500)`, `symbol text check (length(symbol) <= 16)`, `colour text check (colour ~ '^#[0-9a-fA-F]{6}$')`, `hidden boolean not null default false`, `sort_order integer`, `excited_at timestamptz not null default now()`, `excite_pending_at timestamptz`, `is_sample boolean not null default false`. `links`: `origin text not null default 'manual' check (origin in ('text','manual','ai'))`, backfilled: `status = 'suggested'` or `created_by`-AI rows → `ai`; approved rows with `evidence` not null → `text`; others → `manual`. A trigger `notes_not_on_fields` rejects inserting a note whose node is a field (`'Fields hold particles, not notes'`).
- `GraphNode` gains optional `description`, `symbol`, `colour`, `hidden`, `sort_order`, `excited_at`, `excite_pending_at`, `is_sample`.

- [ ] **Step 1: Failing tests** in `schema.test.ts`: a description of 501 characters is rejected; a symbol of 17 is rejected; colour `"red"` is rejected, `"#0B7895"` accepted; a new node gets `excited_at` ≈ now and `hidden = false`; inserting a note for a field rejects `/particles, not notes/`, for a topic succeeds; after migrating, an approved link with evidence has `origin = 'text'` and a suggested one `'ai'` (use `freshDb` up to 0005, insert, then apply 0006 — see `setup.ts` `upTo`).
- [ ] **Step 2: Run** `npx vitest run test/db/schema.test.ts` — Expected: new cases FAIL.
- [ ] **Step 3: Write the migration; extend `GraphNode`.**
- [ ] **Step 4: Run** — PASS; then `npm test` — all green.
- [ ] **Step 5: Commit** `feat(db): columns for particles, half-life, samples and link origin`.

### Task 2: Particle vocabulary everywhere

**Files:**
- Create: `src/lib/particles.ts`, `src/lib/particles.test.ts`, `test/vocabulary.test.ts`
- Modify (wording only): `src/app/page.tsx`, `src/components/Sidebar.tsx`, `src/components/NodeControls.tsx`, `src/components/Backlinks.tsx`, `src/app/node/[id]/page.tsx`, `src/components/editor/link-toolbar.tsx`, `src/components/editor/link-picker.tsx`, `src/components/editor/NoteEditor.tsx`, `src/app/review/page.tsx`, `src/components/ReviewButtons.tsx`, `src/components/map/MapView.tsx`, `src/components/map/FieldCanvas.tsx`, and any other `.tsx` the vocabulary test flags; `e2e/*.ts` selectors.

**Interfaces:**
- Produces:
  - `type ParticleKind = "field" | "hadron" | "quark" | "lepton" | "neutrino"`
  - `kindOf(level: NodeLevel, parentLevel: NodeLevel | null): ParticleKind`
  - `levelOf(kind: ParticleKind): NodeLevel` (field→field, hadron→topic, quark|lepton→concept, neutrino→detail)
  - `kindsUnder(parentKind: ParticleKind | null): ParticleKind[]` (Global Constraints table)
  - `KIND_LABEL: Record<ParticleKind, string>` ("Field", "Hadron", …) and `kindWord(kind)` lower case.
- `src/lib/map/physics.ts` `particleOf` delegates to `kindOf` (same results; its tests stay green).

- [ ] **Step 1: Failing tests.** `particles.test.ts`: `kindOf("concept","topic") === "quark"`, `kindOf("concept","field") === "lepton"`, `kindOf("topic","field") === "hadron"`, `kindOf("detail","concept") === "neutrino"`; `kindsUnder(null)` = `["field"]`, `kindsUnder("field")` = `["hadron","lepton"]`, `kindsUnder("lepton")` = `["neutrino"]`, `kindsUnder("neutrino")` = `[]`; `levelOf("lepton") === "concept"`. `test/vocabulary.test.ts`: reads every `src/**/*.tsx` file and fails listing file:line for any JSX text (`>…<`) or `aria-label|placeholder|title|label|mainTooltip` string attribute value, or string passed to `window.alert`/`confirm`, containing the whole word `topic|topics|concept|concepts|detail|details|page|pages` (case-insensitive).
- [ ] **Step 2: Run** `npx vitest run src/lib/particles.test.ts test/vocabulary.test.ts` — FAIL (module missing; vocabulary hits listed).
- [ ] **Step 3: Implement `particles.ts`; reword every hit.** Wording choices: "Find a particle", "Open {kind}", "Link to particle" / toolbar "↗ Link", Backlinks heading "Interactions", Review "New particles" / "Interactions in {title}", map empty state "Your map is empty. Add a field (a broad subject like “Physics”) to start.", canvas label "Map of your particles as a field", level labels via `KIND_LABEL`. Update e2e selectors to the new names.
- [ ] **Step 4: Run** both tests — PASS; `npm test`, `npx tsc --noEmit`, `npm run lint` — clean.
- [ ] **Step 5: Commit** `feat(ui): physics names everywhere`.

### Task 3: Creating particles with options

**Files:**
- Modify: `src/lib/nodes.ts`, `src/lib/nodes.test.ts`, `src/app/actions.ts`

**Interfaces:**
- Produces:
  - `createNode(sb, { title; parentId?; level?; description?: string | null; colour?: string | null; x?: number; y?: number }): Promise<GraphNode>` — `x/y` given ⇒ `pinned = true`; colour only kept for fields; a missing parent throws `Error("That particle no longer exists")`.
  - `updateNode(sb, id, patch: { description?: string | null; colour?: string | null; hidden?: boolean }): Promise<void>` (trims description; empty → null).
  - `createParticleAction(input: { title: string; parentId: string | null; kind: ParticleKind; description?: string; colour?: string | null; x?: number; y?: number })` → `ActionResult<GraphNode>`; refuses a kind not in `kindsUnder(parent kind)` with "A {kind} can't go there". `updateNodeAction(id, patch)`.
  - `createNodeAction` stays (used by AI review) and maps to `createNode`.

- [ ] **Step 1: Failing tests** in `nodes.test.ts`: field with description + colour stores both; a hadron given a colour stores null colour; `x/y` sets pinned; missing parent → "That particle no longer exists"; `updateNode` trims and nulls an empty description.
- [ ] **Step 2: Run** `npx vitest run src/lib/nodes.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(nodes): create particles with description, colour and position`.

### Task 4: The creation box and the sidebar as folders

**Files:**
- Create: `src/components/CreateParticleBox.tsx`, `src/components/ParticleGlyph.tsx`
- Modify: `src/components/Sidebar.tsx`, `src/components/sidebar-tree.ts`, `src/components/sidebar-tree.test.ts`, `src/lib/map/collapse.ts` (`MapNode` keeps working)

**Interfaces:**
- Produces:
  - `<ParticleGlyph kind size? colour? />` — inline SVG matching the map key (field: filled dot with halo ring; hadron: tinted circle with two dots; quark: dot; lepton: dot + ring; neutrino: hollow ring).
  - `<CreateParticleBox parent: { id: string; title: string; kind: ParticleKind } | null; kinds: ParticleKind[]; defaultKind?: ParticleKind; at?: { x: number; y: number }; fieldOptions?: boolean; onDone(node: GraphNode | null): void />` — a `role="dialog"` named "New {kind} in {parent}" / "New field": name input (autofocus), kind chips (radio group) when `kinds.length > 1`, and when `fieldOptions` and kind is field: description textarea and colour swatches (8 + Auto); Enter/“Add {kind}” submits via `createParticleAction`; Escape cancels; errors shown inline.
  - `buildTree` sorts by `sort_order` (nulls last), then title.
- Sidebar: every field row always shows its toggle (even with no children); each row shows `ParticleGlyph` in its field's colour; "+" on a row opens `CreateParticleBox` with `kindsUnder(kind)` (fields offer Hadron/Lepton, so the separate "+ concept" button goes); the bottom "+ Add field" opens the box with `fieldOptions`.

- [ ] **Step 1: Failing tests** in `sidebar-tree.test.ts`: `sort_order` 2 sorts before 5, and before an unordered sibling; equal order falls back to title.
- [ ] **Step 2: Run** `npx vitest run src/components/sidebar-tree.test.ts` — FAIL.
- [ ] **Step 3: Implement** the glyph, box and sidebar changes.
- [ ] **Step 4: Run** the test, `npx tsc --noEmit`, `npm run lint` — clean.
- [ ] **Step 5: Commit** `feat(ui): one creation box; sidebar fields as folders with particle glyphs`.

### Task 5: The field screen is a folder

**Files:**
- Create: `src/components/FieldView.tsx`, `src/lib/fields.ts`, `src/lib/fields.test.ts`
- Modify: `src/app/node/[id]/page.tsx`, `src/lib/notes.ts` (`getPage` never creates a note for a field), `src/components/map/MapView.tsx` (honour `?focus=<id>`), `e2e/pages.spec.ts` (new test)

**Interfaces:**
- Produces:
  - `fieldContents(sb, fieldId): Promise<{ hadrons: { id; title; quarks: number }[]; leptons: { id; title }[]; counts: { hadrons; quarks; leptons; neutrinos } }>`
  - `legacyFieldNote(sb, fieldId): Promise<{ noteId: string; blocks: number; files: { id: string; name: string }[] } | null>` (null when no note or an empty one)
  - `deleteLegacyFieldNoteAction(fieldId)` → uses `deleteNote` (files released as today).
  - `<FieldView field counts hadrons leptons legacy />`: title (rename as today), "FIELD · N particles", description (textarea, saves on blur via `updateNodeAction`, 500 max with a counter), **Hadrons** list (name + "n quarks", "+ Hadron"), **Leptons** list ("+ Lepton"), "Show on map" (`/map?focus=<id>`), Delete field; if `legacy`: a notice "This field still has old notes (N blocks, files: …). Fields only hold particles now." with **Delete old notes** → confirm dialog naming the files → deletes. No editor, no Backlinks.
- `/node/[id]` renders `FieldView` for fields and the editor for everything else.

- [ ] **Step 1: Failing tests** in `fields.test.ts` (fake Supabase): counts per kind for a small tree; `legacyFieldNote` null for no note and for `[]` content, and lists files for a note with files. New e2e in `pages.spec.ts`: open a field → no editor (`getByRole("textbox", { name: "Description" })` visible, no "+ New note"), type a description, reload, it is still there; "+ Hadron" creates one that appears in the list and the sidebar.
- [ ] **Step 2: Run** `npx vitest run src/lib/fields.test.ts` and `npx playwright test e2e/pages.spec.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** both — PASS.
- [ ] **Step 5: Commit** `feat(fields): fields are folders with a description; old notes removable on confirm`.

### Task 6: ⌘K command palette

**Files:**
- Create: `src/components/CommandPalette.tsx`
- Modify: `src/app/layout.tsx` (mount it; header button "Search ⌘K"), `e2e/pages.spec.ts`

**Interfaces:**
- Consumes: `searchLinkTargetsAction(query)`, `CreateParticleBox`, `kindsUnder`.
- Produces: `<CommandPalette />` — `role="dialog"` "Search and create". Opens on ⌘K / Ctrl+K (captured on `window` in the capture phase with `preventDefault`, so the editor gets no "k") or the header button; Escape closes and restores focus. Typing lists matching particles (glyph, name, kind word) → Enter opens. Last row: **New particle “{query}”…** → second step "Where does it go?": "Nowhere — a new field" plus search over particles; choosing a parent shows the `CreateParticleBox` with the name pre-filled and `kindsUnder(parent kind)`.

- [ ] **Step 1: Failing e2e:** inside a particle's editor press ⌘K → palette opens and the editor text did not gain "k"; type a new name, choose "New particle…", pick an existing hadron, choose Quark → lands on the new quark's screen; Escape closes the palette.
- [ ] **Step 2: Run** `npx playwright test e2e/pages.spec.ts -g "palette"` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(ui): ⌘K to find and create particles`.

### Task 7: The home page

**Files:**
- Modify: `src/app/page.tsx`
- Create: `src/components/FieldCards.tsx`

**Interfaces:**
- Consumes: `fieldContents`, `CreateParticleBox` (inline, `fieldOptions`, not a pop-up), `ParticleGlyph`, sample actions from Task 8.
- Produces the page: heading "Your universe" (serif), one-line hint naming the kinds; **New field** form (name, description, colour swatches incl. Auto); field cards grid (colour glyph, name, description clipped to 2 lines, counts "H · Q · L · ν", "Hidden from map" tag when hidden), each linking to the field; **Sample universe** box: "Load samples" when none, else "Remove samples" (confirm). (Decaying list arrives in round 3.)

- [ ] **Step 1: Failing e2e** in `pages.spec.ts`: on `/`, fill the New field form with a name, description and a colour → the card shows name and description and opens the field screen.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(home): your universe — fuller New field, field cards`.

### Task 8: Sample universe

**Files:**
- Create: `src/lib/samples.ts`, `src/lib/samples.test.ts`
- Modify: `src/app/actions.ts`, `src/app/page.tsx` (controls already placed in Task 7)

**Interfaces:**
- Produces:
  - `SAMPLE: { nodes: { key: string; title: string; kind: ParticleKind; parent: string | null; description?: string; symbol?: string; colour?: string; monthsAgo?: number; text?: string }[]; links: { from: string; to: string; meaning: string }[] }` — the mockup's four fields, nine hadrons, quarks, five leptons, seven neutrinos (titles from the mockup), short one-paragraph `text` for hadrons/quarks/leptons, symbols, a few `monthsAgo` 4–7 so they decay in round 3, links with meanings covering every interaction kind.
  - `loadSamples(sb): Promise<{ created: number }>` — no-op if any `is_sample` node exists; inserts parents before children, notes for non-fields, links with `origin = 'manual'`.
  - `removeSamples(sb): Promise<{ removed: number }>` — deletes `is_sample` nodes deepest level first (notes and files go with `deleteNote`).
  - `loadSamplesAction()`, `removeSamplesAction()`, `hasSamplesAction()`.

- [ ] **Step 1: Failing tests** in `samples.test.ts`: every parent key exists and every kind is allowed under its parent (`kindsUnder`); every link endpoint exists; building the scene (`buildScene` at depth 3 and 0 from the sample as `MapNode`s/`MapLink`s) yields all five particle kinds and all four interaction kinds; `loadSamples` twice creates once; `removeSamples` with none returns 0 (fake Supabase).
- [ ] **Step 2: Run** `npx vitest run src/lib/samples.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(samples): a removable sample universe`.

### Task 9: Whole-app check

- [ ] **Step 1:** `npm run lint && npm test && npm run build && npm run e2e` — all pass (the e2e that need migration 0006 wait for the user's OK to `npx supabase db push --remote`; report which).
- [ ] **Step 2:** Screenshot `/`, a field screen, a quark screen, the sidebar with the samples loaded, ⌘K open, in both themes; fix what is wrong; commit.
