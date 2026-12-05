# Round 3 — Particle and Field Features Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (the user chose native execution) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give particles a symbol, a half-life and the four physics moves, give fields a colour, a hide switch, an order and an overview, and let neutrinos be jotted as one-liners inside their parent.

**Architecture:** No migration: migration 0006 already added `symbol`, `colour`, `hidden`, `sort_order`, `excited_at`, `excite_pending_at`. Rules that can be pure live in small `src/lib` modules with unit tests (`halflife.ts`, `symbol.ts`, `moves.ts`); data changes go through `src/lib` functions taking a `SupabaseClient` (tested with `test/fakes/supabase.ts`) and server actions in `src/app/actions.ts` that call `requireOwner`. The UI changes sit on the particle screen (`src/app/node/[id]/page.tsx`), the field screen (`FieldView`), the sidebar, the home page and the map.

**Tech Stack:** Next.js 16 (app router, server actions), React 19, KaTeX, Supabase, Vitest (+ fake Supabase), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-particles-and-interactions-design.md` (goals 5–6, round 3 in "Order of work"), with the user's decisions from the round 3 brief, which win where they differ.

## Global Constraints

- No migration and no `supabase db push` (ask the user first if one turns out to be needed).
- Vocabulary (`test/vocabulary.test.ts`): no "topic", "concept", "detail", "page" in UI text.
- Interactions have no meanings anywhere in the UI; their kind is always derived (moves change kinds by changing structure only).
- Symbol: ≤ 16 characters, rendered with KaTeX after the name in headings; empty → null.
- Half-life: freshness = `max(0.4, 1 − 0.1 × months since excited_at)`, a month = 30 days. Decaying = freshness < 0.6. A decaying particle needs two Excites ≥ 7 days apart; the second restores 100%. Opening a particle that is not decaying re-excites it. Fields do not decay (they are folders) — builder's call.
- Moves: Deconfine (quark → lepton of its field), Confine into… (lepton → quark of a chosen hadron), Hadronize (quark → hadron of its field; its neutrinos → that hadron's quarks), Tunnel to… (to another field; a quark tunnels as a lepton; a hadron takes its quarks and neutrinos). Neutrinos and fields have no moves.
- A moved particle and everything under it lose their saved map position (`x`, `y` null, `pinned` false) so the map lays them out in their new home.
- Every server action calls `requireOwner`.
- Work on branch `round3` off `main`; keep one ledger, `docs/superpowers/plans/2026-12-05-round3-ledger.md` (one line per task: commit, tests run, anything left).
- While building, run only the tests for the area touched; the full suite once at the end.

## Review Focus

1. Hadronize is several updates with no transaction; if it stops halfway the quark is already a hadron but some children are still neutrinos under it. Running Hadronize again on that hadron must finish the job (it accepts a hadron whose children include neutrinos). Test in Task 3.
2. A decaying particle Excited twice within 7 days stays "1 of 2" and says when the second Excite is allowed; opening it does not reset it. Test in Task 1.
3. Tunnel to the field it is already in, or Confine into a hadron that no longer exists → a clear error, nothing changed. Test in Task 3.
4. A symbol with bad TeX (e.g. `\frac{`) shows the raw text instead of breaking the heading or the map. Test in Task 2.
5. Reordering in the sidebar while a particle is dragged onto a different field's list does nothing (reorder only within one field). Test in Task 5.

---

### Task 1: Half-life, Excite and the Decaying list

**Files:**
- Create: `src/lib/halflife.ts`, `src/lib/halflife.test.ts`, `src/components/Excite.tsx`, `src/components/DecayingList.tsx`
- Modify: `src/app/actions.ts`, `src/app/node/[id]/page.tsx`, `src/app/page.tsx`, `src/lib/map/load.ts`, `src/lib/map/collapse.ts` (`MapNode.excited_at?`), `src/lib/map/physics.ts` (scene node `freshness`), `src/components/map/draw.ts`, `e2e/pages.spec.ts`

**Interfaces:**
- Produces:
  - `freshness(excitedAt: string | Date, now: Date): number` (0.4–1); `isDecaying(f: number): boolean` (`f < 0.6`).
  - `type ExciteState = { freshness: number; decaying: boolean; pendingSince: string | null; nextAllowed: string | null }`; `exciteState(node: { level; excited_at; excite_pending_at }, now): ExciteState` — fields always `{ freshness: 1, decaying: false, … }`; `nextAllowed` = pending + 7 days when pending is set.
  - `exciteParticle(sb, id, now = new Date()): Promise<ExciteState>` — not decaying → `excited_at = now`, pending null; decaying, no pending → `excite_pending_at = now`; decaying, pending ≥ 7 days ago → `excited_at = now`, pending null; pending < 7 days → throws `Excite again on {d MMM}` (en-GB short date).
  - `touchParticle(sb, id, now): Promise<void>` — re-excites only when not a field and not decaying (called by the particle screen on open).
  - `listDecaying(sb, now): Promise<{ id; title; kind: ParticleKind; field: { id; title; colour } ; state: ExciteState }[]>` — decaying non-field particles, least fresh first.
  - Actions: `exciteAction(id)` (revalidate `/`, `/map`, `/node/{id}`), `listDecayingAction()`.
  - `<Excite id initial: ExciteState />` — shows "Decaying · {n}%" and a button "Excite" / "Excite (1 of 2)"; the error or "Fully excited" in `role="status"`.
  - Home page: `<DecayingList>` section "Decaying" (glyph, title link, field, %, Excite button); empty → "Nothing is decaying."
  - Map: scene nodes carry `freshness`; draw multiplies each particle's and label's alpha by it (fields stay 1).

- [ ] **Step 1: Failing tests** in `halflife.test.ts`: freshness at 0, 1, 4, 6, 12 months → 1, 0.9, 0.6, 0.4, 0.4; 4 months is not decaying, 4 months + 1 day is; `exciteParticle` on a fresh particle sets `excited_at`; on a decaying one first sets pending ("1 of 2"), a second call 3 days later throws "Excite again on …" and changes nothing, a call 7 days later sets `excited_at` and clears pending; `touchParticle` leaves a decaying particle and a field untouched; `listDecaying` is ordered least fresh first and skips fields.
- [ ] **Step 2: Run** `npx vitest run src/lib/halflife.test.ts` — FAIL.
- [ ] **Step 3: Implement** the lib, actions, `touchParticle` call in `NodeView` (before reading the page), `<Excite>` under the kind line when decaying, the home list, and map brightness.
- [ ] **Step 4: Failing → passing e2e** in `pages.spec.ts` ("half-life: a decaying particle needs two Excites"): a quark made with `excited_at` 5 months ago shows on the home page under Decaying; opening it does not remove it; Excite → "1 of 2"; set `excite_pending_at` 8 days back via `admin()`, Excite → gone from Decaying. Run `npx vitest run src/lib/halflife.test.ts src/lib/map` and `npx playwright test e2e/pages.spec.ts -g half-life` — PASS.
- [ ] **Step 5: Commit** `feat(half-life): particles fade, Excite brings them back, Decaying list on home`.

### Task 2: Symbols

**Files:**
- Create: `src/lib/symbol.ts`, `src/lib/symbol.test.ts`, `src/components/Symbol.tsx`
- Modify: `src/lib/nodes.ts` (`updateNode` patch + `symbol`), `src/lib/nodes.test.ts`, `src/app/actions.ts` (`updateNodeAction` patch type), `src/components/NodeControls.tsx` (`NodeTitle` gets `symbol` + editor), `src/app/node/[id]/page.tsx`, `src/components/FieldView.tsx`, `src/lib/map/load.ts`, `src/lib/map/collapse.ts` (`MapNode.symbol?`), `src/components/map/draw.ts`, `src/components/map/MapView.tsx` (cards)

**Interfaces:**
- Produces:
  - `cleanSymbol(s: string | null | undefined): string | null` — trimmed, empty → null, > 16 chars → throws "A symbol is at most 16 characters".
  - `symbolHtml(tex: string): string | null` — KaTeX `renderToString(tex, { throwOnError: true, output: "html" })`, null on error.
  - `symbolText(tex: string): string` — for the canvas, which cannot run KaTeX: Greek letters and common commands (`\hbar`→ℏ, `\otimes`→⊗, `\mathcal{H}`→ℋ, `\hat{H}`→Ĥ, …) to Unicode, `^`/`_` of single characters or `{…}` digits/letters to super/subscripts where Unicode has them, braces and other backslashes dropped. Unknown commands → their name without the backslash.
  - `<Symbol tex className? />` — KaTeX span, or the raw text in `font-mono` when `symbolHtml` is null.
  - `updateNode(sb, id, { symbol })` uses `cleanSymbol`.
  - `NodeTitle({ id, title, symbol })`: the heading shows `<Symbol>` after the name; a small "Symbol" input (`aria-label="Symbol"`, `maxLength=16`, placeholder `e.g. \hbar`) saves on blur. Fields get it too.
  - Map: labels draw `title + "  " + symbolText(symbol)`; hover and selected cards show `<Symbol>`.

- [ ] **Step 1: Failing tests:** `symbol.test.ts` — `cleanSymbol("  ")` null, 17 chars throws the exact message; `symbolHtml("\\hbar")` contains `katex`; `symbolHtml("\\frac{")` null; `symbolText` on `\hbar`, `\sigma_i`, `E^{(1)}`, `\hat{H}\psi`, `\mathcal{H}`, `\otimes` → `ℏ`, `σᵢ`, `E⁽¹⁾`, `Ĥψ`, `ℋ`, `⊗`. `nodes.test.ts` — `updateNode` stores a trimmed symbol and null for blank.
- [ ] **Step 2: Run** `npx vitest run src/lib/symbol.test.ts src/lib/nodes.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the same — PASS. One e2e in `pages.spec.ts` ("a symbol shows after the name"): type `\hbar` in Symbol, blur, reload → heading has a `.katex` element.
- [ ] **Step 5: Commit** `feat(symbol): a short KaTeX symbol after the name, on screens and the map`.

### Task 3: The four moves

**Files:**
- Create: `src/lib/moves.ts`, `src/lib/moves.test.ts`, `src/components/Moves.tsx`
- Modify: `src/app/actions.ts`, `src/app/node/[id]/page.tsx`, `e2e/pages.spec.ts`

**Interfaces:**
- Consumes: `kindOf`, `levelOf`, `getNode` (export it from `nodes.ts`), `descendantsOf` logic (a query for children and grandchildren).
- Produces:
  - `movesFor(kind: ParticleKind): ("deconfine" | "confine" | "hadronize" | "tunnel")[]` — quark: deconfine, hadronize, tunnel; lepton: confine, tunnel; hadron: tunnel; field, neutrino: none.
  - `deconfine(sb, id)`, `confine(sb, id, hadronId)`, `hadronize(sb, id)`, `tunnel(sb, id, fieldId)` — each `Promise<void>`, each first checks the particle's current kind and throws "That move doesn't fit a {kind}" otherwise. `confine` throws "That hadron no longer exists" / requires a hadron; `tunnel` throws "It is already in that field" for its own field and requires a field. `hadronize` updates the particle (`level 'topic'`, parent = its field) **first**, then each neutrino child to `level 'concept'`; it also accepts a hadron that still has neutrino children and only does the second half (Review Focus 1). Every move clears `x`, `y`, `pinned` on the particle and everything under it.
  - Action: `moveAction(id, move, targetId?: string)` (revalidate `/`, `/map`, `/node/{id}`, the old and new parent).
  - `<Moves id kind />` on the particle screen next to Delete: buttons "Deconfine", "Hadronize", "Confine into…", "Tunnel to…" from `movesFor`; the last two open an inline search (`searchLinkTargetsAction` filtered to hadrons / fields, excluding its own field for Tunnel); one line under each button says what it does (e.g. "Leaves its hadron and becomes a lepton of {field}"); after success `TREE_CHANGED` + `router.refresh()`; errors in `role="alert"`.

- [ ] **Step 1: Failing tests** in `moves.test.ts` (fake Supabase): `movesFor` table; deconfine makes a quark's parent its field and clears its and its neutrinos' positions; confine of a lepton into a hadron of another field works; confine of a quark throws "That move doesn't fit a quark"; hadronize turns a quark with two neutrinos into a hadron under the field with two quarks; hadronize on a hadron that still holds a neutrino converts only that neutrino; tunnel of a quark to another field leaves it a concept under that field; tunnel of a hadron moves only the hadron row (children follow by parent); tunnel to its own field throws "It is already in that field" and changes nothing.
- [ ] **Step 2: Run** `npx vitest run src/lib/moves.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** it — PASS. e2e in `pages.spec.ts` ("moves: hadronize, deconfine, tunnel") against the real database so the level trigger is exercised: a quark with a neutrino → Hadronize → heading kind "Hadron", the neutrino's kind "Quark"; that new quark → Deconfine → "Lepton"; → Tunnel to another field → breadcrumb shows the new field. `npx playwright test e2e/pages.spec.ts -g moves` — PASS.
- [ ] **Step 5: Commit** `feat(moves): deconfine, confine, hadronize and tunnel particles`.

### Task 4: Field colour, hide, overview and Higgs neighbours

**Files:**
- Modify: `src/lib/fields.ts` (+ `connectedFields`), `src/lib/fields.test.ts`, `src/lib/nodes.ts` (`updateNode` validates colour), `src/components/FieldView.tsx`, `src/app/node/[id]/page.tsx`, `src/lib/map/load.ts` (+ `hidden`), `src/lib/map/collapse.ts` (`MapNode.hidden?`), `src/components/map/MapView.tsx`, `src/components/FieldCards.tsx` (hidden tag if missing), `e2e/pages.spec.ts`, `e2e/map.spec.ts`

**Interfaces:**
- Produces:
  - `updateNode` colour: `#rrggbb` (any case) or null, else throws "Pick a colour like #4FC3E0".
  - `connectedFields(sb, fieldId, limit = 3): Promise<{ id; title; colour: string | null; count: number }[]>` — approved links (any origin, any type) with one end in this field (the field or anything under it) and the other in a different field, counted per other field, most first then title; fields with 0 left out.
  - FieldView: a colour row (`<input type="color" aria-label="Field colour">` saving on change, "Use palette colour" when set); a checkbox "Hidden from the map"; an overview line "{h} hadrons · {q} quarks · {l} leptons · {n} neutrinos" (singular when 1); a "Most connected" list (glyph in that field's colour, link, "{count} interactions") — empty → "No interactions with other fields yet."
  - Map: hidden fields start unchecked in the Fields panel (the user can still tick one to look), so neither they nor their particles are drawn.

- [ ] **Step 1: Failing tests** in `fields.test.ts`: `connectedFields` counts a quark→other-field-lepton link and a field→field link for the same other field as 2, ignores links inside the field and `suggested` rows, orders by count. In `nodes.test.ts`: colour `"red"` throws the exact message, `"#a1B2c3"` is stored, null clears.
- [ ] **Step 2: Run** `npx vitest run src/lib/fields.test.ts src/lib/nodes.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS. e2e: `pages.spec.ts` ("field: colour, hide, overview") — set colour, reload, the header glyph uses it; tick hidden → the home card shows "Hidden"; `map.spec.ts` — a hidden field's checkbox starts unchecked and its name isn't in `data-fields`/the scene hook. Run those two specs with `-g`.
- [ ] **Step 5: Commit** `feat(fields): colour, hide from map, overview and most-connected fields`.

### Task 5: Drag to reorder in the sidebar

**Files:**
- Create: `src/lib/reorder.ts`, `src/lib/reorder.test.ts`
- Modify: `src/lib/nodes.ts` (+ `setOrder`), `src/app/actions.ts`, `src/components/Sidebar.tsx`, `e2e/pages.spec.ts`

**Interfaces:**
- Produces:
  - `moveInList(ids: string[], dragged: string, before: string | null): string[]` (pure; `before` null = to the end; unknown ids → list unchanged).
  - `setOrder(sb, parentId, ids: string[]): Promise<void>` — every id must be a child of `parentId` (else throws "Those aren’t all in one field"); writes `sort_order = index`.
  - `reorderAction(parentId, ids)` (revalidate `/`, `/map`, `/node/{parentId}`).
  - Sidebar: a field's direct children (hadrons and leptons) are `draggable`; HTML5 drag-and-drop shows a 2px line where it will land; drop calls `moveInList` then `reorderAction`, optimistic update, reload on error. Drops onto rows of another parent are ignored. Keyboard: in the row's existing hover controls, "Move up"/"Move down" buttons (`aria-label="Move {title} up"`) do the same.
- Consumes: `byOrder` (already orders sidebar, FieldView and map).

- [ ] **Step 1: Failing tests:** `reorder.test.ts` — move to front, to the end, onto itself (unchanged), unknown id (unchanged); `setOrder` writes 0..n-1 and refuses a child of another field.
- [ ] **Step 2: Run** `npx vitest run src/lib/reorder.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS. e2e ("sidebar: reorder a field's particles"): with hadrons A, B, C, "Move C up" twice → sidebar order C, A, B, and the field screen's Hadrons list matches after reload.
- [ ] **Step 5: Commit** `feat(sidebar): drag or move up/down to reorder a field's hadrons and leptons`.

### Task 6: Quick neutrinos

**Files:**
- Create: `src/components/QuickNeutrinos.tsx`
- Modify: `src/app/node/[id]/page.tsx` (quarks and leptons only; children via `listChildren`), `e2e/pages.spec.ts`

**Interfaces:**
- Consumes: `createParticleAction({ title, parentId, kind: "neutrino" })`, `renameNodeAction`, `listChildren`.
- Produces: `<QuickNeutrinos parentId initial: { id; title; symbol }[] />` — section "Neutrinos": one row per neutrino (glyph, an inline title input saving on blur, symbol, an "Open" link `aria-label="Open {title}"`); a last input `aria-label="New neutrino"` placeholder "Add a neutrino…" — Enter creates it, clears, keeps focus; errors `role="alert"`. Sits between Interactions and the editor.

- [ ] **Step 1: Failing e2e** ("quick neutrinos: jot one-liners, open later"): on a quark type "Spin up" Enter, "Spin down" Enter → two rows, focus still in the new-neutrino box; rename one inline, reload, name kept; "Open Spin up" → its screen says "Neutrino".
- [ ] **Step 2: Run** `npx playwright test e2e/pages.spec.ts -g "quick neutrinos"` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — PASS.
- [ ] **Step 5: Commit** `feat(neutrinos): jot neutrinos as one-liners inside their parent`.

### Task 7: Map touch-ups and whole-app check

**Files:**
- Modify: `src/components/map/FieldCanvas.tsx`, `src/components/map/MapView.tsx`

- [ ] **Step 1: Fix** the cancelled-drag preview: `onPointerCancel` does what `onPointerLeave` does (clears `pending` and the gesture, redraws). Move the selected-particle card below the Scale panel's reach: it sits at `right-5 top-5` with `max-h-[calc(50%-110px)] overflow-y-auto`, or the Scale panel moves to `bottom-5 right-5` — pick whichever leaves both fully visible at 1280×800 and check with one screenshot.
- [ ] **Step 2:** `npm run lint && npm test && npm run build && npm run e2e` — all pass.
- [ ] **Step 3:** A few screenshots (light theme only unless something looks off): a particle screen with symbol, Excite, Moves and Neutrinos; the field screen; the home page's Decaying list; the map with faded particles. Fix what is wrong; commit `fix(map): cancelled touch drag clears its line; selected card leaves Scale visible`.
- [ ] **Step 4:** Final whole-branch review by a fresh opus subagent; fix Critical/Important with a failing test first; then ask the user before merging.
