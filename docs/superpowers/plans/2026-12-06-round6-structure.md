# Round 6: Structure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sidebar drag-to-convert with a confirmation, ⌘Z undo of moves and drops, a ⋯ menu per sidebar row, and a field outline.

**Architecture:** Pure rules (`src/lib/placing.ts`) decide what a drop makes and when it's refused. Every structural change (`moves.ts` and the new `place`) returns an `UndoRecord` of before/after placements; `restore` checks and reverts it. The browser keeps the records (`UndoHost`, mounted in `AppShell`) and listens for ⌘Z outside editable elements.

**Tech Stack:** Next.js 16, React, Supabase, Tailwind 4, Vitest (`test/fakes/supabase`), Playwright (live Supabase, stamp-named rows, `cleanup`).

**Spec:** `docs/superpowers/specs/2026-12-06-round6-structure-design.md`

## Global Constraints

- Next.js 16: read `node_modules/next/dist/docs` before writing Next code (`AGENTS.md`).
- No new libraries; HTML drag and drop as today. No database change, no `supabase db push`, no merge without asking.
- Undo covers moves and sidebar drops only. Not renames, colours, symbols or deletes. No redo. Kept in the tab, last 20.
- Converting by drag only in the sidebar; fields are never dragged; a field row has no edge drop zones.
- Copy: dialog "Quark Span → Lepton Span" plus "in <where it lands>"; note "Deconfined Span · ⌘Z to undo", "Undone", "Can't undo: Span has changed since."; refusal "Move its 3 quarks out first."; delete "Delete Span, its notes and attached files?".
- Tests first. Run only the touched tests while building; the full e2e once at the end, on a production build (`E2E_BASE_URL`).

## Review Focus

1. A particle dropped into itself or one of its own descendants: refused on the server too, not only in the UI. (Task 2 test.)
2. A drop whose target was deleted or changed since the sidebar loaded: an error message, nothing written. (Task 2 test.)
3. ⌘Z pressed while the rename box, symbol box or a note is focused: no structural undo. (Task 3 e2e.)
4. Undo after the particle was moved again (another page or tab): refused with "Can't undo", nothing written. (Task 2 test.)
5. Order in the new parent: the particle lands exactly before the target; its old and new siblings keep a gap-free order. (Task 2 test.)

---

### Task 1: Drop rules

**Files:**
- Create: `src/lib/placing.ts`
- Test: `src/lib/placing.test.ts`

**Interfaces:**
- Consumes: `ParticleKind`, `kindsUnder`, `kindWord` from `src/lib/particles.ts`.
- Produces:
  - `kindAfterDrop(dragged: ParticleKind, into: ParticleKind): ParticleKind | null` — null when refused (into a neutrino, or dragging a field).
  - `dropRefusal(dragged: ParticleKind, childKinds: ParticleKind[], into: ParticleKind): string | null` — the message, or null when allowed.

- [ ] **Step 1: Write the failing tests**

```ts
it.each([
  ["hadron", "field", "hadron"], ["quark", "field", "lepton"], ["lepton", "field", "lepton"], ["neutrino", "field", "lepton"],
  ["hadron", "hadron", "quark"], ["lepton", "hadron", "quark"], ["neutrino", "hadron", "quark"],
  ["hadron", "quark", "neutrino"], ["quark", "lepton", "neutrino"],
  ["quark", "neutrino", null], ["field", "field", null],
])("a %s dropped into a %s becomes %s", (d, i, k) => expect(kindAfterDrop(d, i)).toBe(k));
it("refuses a hadron with quarks into a hadron", () => expect(dropRefusal("hadron", ["quark", "quark", "quark"], "hadron")).toBe("Move its 3 quarks out first."));
it("lets a hadron holding only neutrinos become a quark", () => expect(dropRefusal("hadron", ["neutrino"], "hadron")).toBeNull());
it("refuses a lepton with a neutrino into a quark", () => expect(dropRefusal("lepton", ["neutrino"], "quark")).toBe("Move its 1 neutrino out first."));
it("refuses anything into a neutrino", () => expect(dropRefusal("quark", [], "neutrino")).toMatch(/can't hold/));
```

- [ ] **Step 2: Run** `npx vitest run src/lib/placing.test.ts` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement.** A hadron into a field stays a hadron; anything else into a field is a lepton; into a hadron a quark; into a quark/lepton a neutrino. Children fit when every child kind, re-derived under the new kind, is in `kindsUnder(newKind)` (a child neutrino stays a neutrino; a child quark under a quark doesn't fit). Count words: "1 neutrino", "3 quarks". Into a neutrino: "A neutrino can't hold anything."
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `feat(placing): what a drop makes and when it's refused`.

### Task 2: Undo records, `place` and `restore` (server)

**Files:**
- Create: `src/lib/undo.ts`, `src/lib/undo.test.ts`
- Modify: `src/lib/moves.ts` (moves return records; add `place`), `src/lib/moves.test.ts`, `src/app/actions.ts` (`moveAction` returns the record; add `placeAction`, `undoAction`)

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `type Placement = { parent_id: string | null; level: NodeLevel; sort_order: number | null; x: number | null; y: number | null; pinned: boolean }`
  - `type UndoRecord = { label: string; rows: { id: string; title: string; before: Placement; after: Placement }[] }` — `label` e.g. "Deconfined Span", "Moved Span".
  - `snapshot(sb, ids: string[]): Promise<Map<string, Placement & { title: string }>>`
  - `recordOf(label, before: Map, after: Map): UndoRecord` (only rows whose placement changed)
  - `restore(sb, record: UndoRecord): Promise<void>` — throws `Can't undo: <title> has changed since.` if any row's current placement ≠ `after` (title changes ignored); otherwise writes every `before`.
  - `deconfine/confine/hadronize/tunnel(...)`: now `Promise<UndoRecord>` (snapshot the particle, its descendants and the siblings whose order changes, before and after).
  - `place(sb, id, parentId, beforeId: string | null): Promise<UndoRecord>` — checks with `dropRefusal`, refuses fields, refuses a parent that is the particle or inside it ("It can't go inside itself."), refuses a missing parent ("That place no longer exists"); sets `parent_id`, `level` (`levelOf(kindAfterDrop)`), renumbers `sort_order` 0..n of the new parent's children with it before `beforeId` (end when null) and of the old parent's children; unplaces it and its descendants when the parent changed; label "Moved <title>".
  - `placeAction(id, parentId, beforeId)`, `undoAction(record)` → `Result<UndoRecord>` / `Result<void>`; both revalidate `/`, `/map`.

- [ ] **Step 1: Write the failing tests** (in `moves.test.ts` with the existing `universe()`; in `undo.test.ts` for `restore`):
  - `deconfine` returns a record whose `pauli` row has `before.parent_id "spin"`, `after.parent_id "phys"`, and includes `up`/`down` (unplaced).
  - `place(s, "planck", "spin", null)` makes planck a quark (`level "concept"`, parent spin), last in order.
  - `place(s, "up", "phys", "planck")` makes up a lepton (`level "concept"`) with sort_order just before planck; phys's children are numbered 0..n with no gaps; pauli's remaining child down is renumbered 0.
  - `place(s, "spin", "spin", null)` and `place(s, "spin", "pauli", null)` reject "It can't go inside itself." (Review Focus 1).
  - `place(s, "spin", "eigen", null)` rejects "Move its 1 quark out first."
  - `place(s, "planck", "gone", null)` rejects "That place no longer exists" and nothing changed (Review Focus 2).
  - `place(s, "phys", "maths", null)` rejects (fields can't be dragged).
  - `restore` after `place` puts every row back exactly (`before`, positions included).
  - `restore` after the particle was moved again rejects "Can't undo: Planck has changed since." and writes nothing (Review Focus 4).
  - `restore` ignores a rename since.
- [ ] **Step 2: Run** `npx vitest run src/lib/moves.test.ts src/lib/undo.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** as in Interfaces. Existing `moves.test.ts` assertions about rows must still pass.
- [ ] **Step 4: Run** the same — Expected: PASS. Then `npx tsc --noEmit` — Expected: clean (`Moves.tsx` still compiles; it ignores the returned data until Task 3).
- [ ] **Step 5: Commit** `feat(moves): every move returns an undo record; place and restore`.

### Task 3: ⌘Z in the browser and the note

**Files:**
- Create: `src/components/UndoHost.tsx`
- Modify: `src/components/AppShell.tsx` (mount it), `src/components/Moves.tsx` (push the record)
- Test: `e2e/structure.spec.ts` (new)

**Interfaces:**
- Consumes: `UndoRecord`, `undoAction` (Task 2).
- Produces: `pushUndo(record: UndoRecord): void` (fires `UNDO_PUSH = "gauge:undo-push"` with the record); `UndoHost` keeps the last 20, shows a `role="status"` note at the bottom ("<label> · ⌘Z to undo"; "Undone"; the error text), fades after ~4 s; on ⌘Z/Ctrl+Z (no Shift) when `document.activeElement` is not an input, textarea, select or inside `[contenteditable="true"]`, pops and calls `undoAction`, then `router.refresh()` and dispatches `TREE_CHANGED`. On failure the record is dropped (not retried).

- [ ] **Step 1: Write the failing e2e** `"⌘Z undoes a move, not typing"`: make field+hadron+quark; open the quark; click Deconfine; expect status "Deconfined <title> · ⌘Z to undo"; expect kind "Lepton"; press `ControlOrMeta+z` with focus on the page body; expect kind "Quark" and status "Undone"; DB row `parent_id` = hadron. Then click into the note editor, type "abc", press ⌘Z: the text loses "c" and the kind stays "Quark" (Review Focus 3).
- [ ] **Step 2: Run** `npx playwright test e2e/structure.spec.ts` — Expected: FAIL (no status).
- [ ] **Step 3: Implement** `UndoHost`, mount it in `AppShell`, call `pushUndo(res.data)` after a successful move in `Moves.tsx`.
- [ ] **Step 4: Run** the same — Expected: PASS.
- [ ] **Step 5: Commit** `feat(undo): ⌘Z takes back moves, with a note`.

### Task 4: Sidebar drag to convert

**Files:**
- Modify: `src/components/Sidebar.tsx` (drag any non-field row; zones; dialog; refusal; remove ↑/↓; use `placeAction` for reorders too)
- Create: `src/components/ConvertDialog.tsx`
- Test: `e2e/structure.spec.ts`

**Interfaces:**
- Consumes: `kindAfterDrop`, `dropRefusal` (Task 1), `placeAction` (Task 2), `pushUndo` (Task 3).
- Produces: drop zones: top quarter of a row = before it (same parent as that row), bottom quarter = before the row's next sibling (end when last), middle = inside (end). Field rows: middle only. Indicator: `inset 0 2px 0 var(--ink)` above / `inset 0 -2px 0 var(--ink)` below / row `bg-[var(--chip)]` ring for inside, set as `data-drop="before|after|inside"` on the row for tests. A drop with a refusal shows it in the undo note's status (same `role="status"`), no write. A kind change opens `ConvertDialog` (`role="dialog"` named "Change particle?", text "Quark Span → Lepton Span" and "in <target title>", buttons Confirm / Cancel). The ↑/↓ buttons are gone.

- [ ] **Step 1: Write the failing e2e tests** in `structure.spec.ts`:
  - `"dragging a neutrino onto a field makes it a lepton, after confirming, and ⌘Z takes it back"`: field F with lepton L holding neutrino N; drag sidebar row N onto F's middle (`dragTo` with `targetPosition` at the row's vertical centre); dialog shows "Neutrino N → Lepton N" and "in F"; Cancel: nothing changed in DB; drag again, Confirm: DB `level "concept"`, parent F; ⌘Z: back under L as `detail`.
  - `"a hadron with quarks can't be dropped into a hadron"`: drag hadron H1 (with a quark) onto hadron H2: status "Move its 1 quark out first."; no dialog; DB unchanged.
  - `"reordering in a field needs no confirmation"`: two leptons A, B; drag B onto A's top quarter: no dialog; DB sort_order B < A.
  - Sidebar rows have no "Move … up/down" buttons.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.** The sidebar already has every node (`nodes`), so kinds and children come from it. The server re-checks everything (`place`).
- [ ] **Step 4: Run** `npx playwright test e2e/structure.spec.ts` — Expected: PASS. Run `npx vitest run src/lib/reorder.test.ts` (still PASS; `moveInList` stays).
- [ ] **Step 5: Commit** `feat(sidebar): drag any particle to move or convert it`.

### Task 5: ⋯ menu

**Files:**
- Create: `src/components/RowMenu.tsx`, `src/components/SymbolBox.tsx`
- Modify: `src/components/Sidebar.tsx` (⋯ replaces +; rename in place)
- Test: `e2e/structure.spec.ts`

**Interfaces:**
- Consumes: `kindsUnder`, `kindWord`, existing `renameNodeAction`, `updateNodeAction(id, { symbol })`, `deleteNodeAction`, `renderTex` (`src/components/editor/math.tsx`), the sidebar's existing `setCreating` box.
- Produces: button `aria-label="More for <title>"`; `role="menu"` with `menuitem`s "Add hadron", "Add lepton", … (one per fitting kind), "Rename", "Symbol", "Delete" (red text). Rename: the row's link becomes `textbox` "Rename <title>"; Enter saves, Escape cancels, blur saves. `SymbolBox`: `role="dialog"` "Symbol", `textbox` "LaTeX", preview `data-testid="symbol-preview"`, Done button; empty saves no symbol. Delete: `window.confirm("Delete <title>, its notes and attached files?")`; the server's "Move or delete its children first" is shown in the status note. Menu closes on Escape, outside click, after an action.

- [ ] **Step 1: Write the failing e2e** `"the ⋯ menu adds, renames, sets a symbol and deletes"`: field F with hadron H; open "More for H": items Add quark, Add neutrino, Rename, Symbol, Delete; Rename → type "H2" Enter → DB title; Symbol → type `\psi` → preview has `.katex` → Done → DB symbol `\psi`; Add quark → existing name box → DB child; Delete on the (childless) quark → accept dialog → row gone, DB gone; Delete on H with a child → status "Move or delete its children first", H stays. Press ⌘Z while the rename box is focused: nothing structural happens (Review Focus 3).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx playwright test e2e/structure.spec.ts` — Expected: PASS. Run the existing sidebar-touching e2e (`npx playwright test -g "sidebar|palette"`) — Expected: PASS (update any test that clicked the old "+" or ↑/↓ to use the menu or drag; ledger it).
- [ ] **Step 5: Commit** `feat(sidebar): a ⋯ menu per row`.

### Task 6: Field outline

**Files:**
- Modify: `src/lib/fields.ts` (`fieldContents` adds `outline`; quarks counted by level, not all children), `src/lib/fields.test.ts`
- Create: `src/components/FieldOutline.tsx`
- Modify: `src/components/FieldView.tsx` (render it below Leptons)
- Test: `e2e/pages.spec.ts`

**Interfaces:**
- Produces: `type OutlineItem = { id: string; title: string; kind: ParticleKind; children: OutlineItem[] }`; `FieldContents.outline: OutlineItem[]` (hadrons first then leptons, each in `sort_order`; hadrons' children: quarks then neutrinos; quarks'/leptons' children: neutrinos). `FieldContents.counts.quarks` counts only `concept` children of hadrons; `counts.neutrinos` includes hadrons' own neutrinos. No more queries than today (the three `childrenOf` calls already return everything).
- `FieldOutline`: `<section aria-label="Everything in this field">` with a toggle button "Everything in this field · N" (`aria-expanded`), closed by default, state in `localStorage` `gauge:outline:<fieldId>`; open: nested `ul`, each line `ParticleGlyph` + `Link` to `/node/<id>`, indented 16px per level.

- [ ] **Step 1: Write the failing unit tests** in `fields.test.ts`: a field with hadron H {quark Q {neutrino n1}, neutrino n2} and lepton L {neutrino n3} gives `outline` `[{H, children:[{Q, children:[{n1}]}, {n2}]}, {L, children:[{n3}]}]` with kinds; `counts` `{ hadrons: 1, quarks: 1, leptons: 1, neutrinos: 3 }`.
- [ ] **Step 2: Run** `npx vitest run src/lib/fields.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `fieldContents` changes; then the component.
- [ ] **Step 4: Run** the unit test — Expected: PASS. Add e2e `"a field shows everything in it in an outline"` in `pages.spec.ts`: closed by default (links hidden); open: quark and neutrino links visible, indented deeper than the hadron; click the quark link → its page; back: still open after reload. Run `npx playwright test -g "outline"` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(field): an outline of everything in the field`.

### Task 7: Finish

- [ ] Full unit suite `npx vitest run`, `npx tsc --noEmit`, `npx eslint src` — all clean.
- [ ] Production build and full e2e: `npm run build`, `npx next start -p 3000` is not possible while the user's dev server holds 3000, so use `-p 3100` with `E2E_BASE_URL=http://localhost:3100`; known setup failures (dev-only map hook tests, PDF CORS on 3100) are listed, not fixed.
- [ ] Final Opus review of the branch; fix Critical/Important with a failing test first; ledger the rest.
