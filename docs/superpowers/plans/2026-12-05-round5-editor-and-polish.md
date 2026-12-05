# Round 5 — Editor and polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make particle pages dark-mode, Notion-like and consistent: word-backed interactions only, hover locations, quark chips, tabs, a contents strip, inline code, a fitted Interact button and a LaTeX box for inline maths.

**Architecture:** Data rules live in `src/lib` (pure or Supabase-taking functions, Vitest with `fakeSupabase`). Editor features are BlockNote custom specs and React overlays in `src/components/editor`, with pure helpers split out for unit tests. What the user sees is proven by Playwright against the live Supabase, adding to `e2e/pages.spec.ts` / `e2e/links.spec.ts` (new file `e2e/editor.spec.ts` for tabs, contents, maths, code, hover card).

**Tech Stack:** Next.js 16 (read `node_modules/next/dist/docs` before writing Next code), React, Supabase, BlockNote 0.57 (`@blocknote/react`, `@blocknote/mantine`), Tailwind 4, KaTeX, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-05-round5-editor-and-polish-design.md`

## Global Constraints

- Tests first: watch each test fail, then pass.
- While building, run only the tests for the area touched (`npx vitest run <file>`, `npx playwright test <file> -g "<name>"`). Full `npm test` and `npm run e2e` once at the end.
- E2E rows are stamp-named and removed by `cleanup` from `e2e/helpers.ts`.
- No `npx supabase db push --remote` and no merge without asking the user. No migration is expected.
- No typed shortcuts for maths (`$…$`, `$$`) or code (backticks). Maths only from `/` → Inline math and `/` → Equation. Inline code only from the toolbar button.
- Quark blocks: grey chip, no icon, no glyph.
- Switching tabs is not an edit (no save, no ⌘Z step). The open tab is kept in `localStorage` under `gauge:tab:<tabsBlockId>`.
- Old samples are replaced automatically on the home page, unless `removeSamples` refuses (user's own particles inside samples).
- Both themes must read well. The light theme keeps working.
- Few screenshots: one dark particle page and one with tabs + contents strip, saved to `docs/superpowers/screenshots/round5-*.png`.

## Review Focus

1. A note saved before this round (no tabs, quark blocks, neutrino lines) opens unchanged except the quark chip look, and the round 4 repairs don't move blocks into or out of tabs. Pinned by a Vitest case in Task 9 (`ensureTabsShape` leaves a tab-free document identical) and the existing e2e hadron tests run in Task 9.
2. Words to a particle that also has a hand-made link (either direction) still show in the Interactions summary. Pinned in Task 1 (`syncTextLinks` writes the text row despite a manual row).
3. Escape in the maths box on a *new* inline equation leaves no empty equation behind, and on an existing one restores the old LaTeX. Pinned in Task 7 e2e.
4. Typing `$5 and $10` or `` `x` `` in a paragraph stays plain text. Pinned in Task 6 and Task 7 e2e.
5. Dark theme: no element on a particle page keeps a white background. Pinned in Task 3 e2e by checking computed backgrounds of the editor, peek, picker and menus.

---

### Task 1: Interactions only from words

**Files:**
- Modify: `src/lib/links.ts` (`syncTextLinks`), `src/lib/interactions.ts` (`listInteractions`), `src/lib/map/load.ts` (`loadGraph`), `src/lib/fields.ts` (`connectedFields`), `src/lib/tidy.ts`, `src/app/page.tsx`
- Test: `src/lib/links.test.ts`, `src/lib/interactions.test.ts`, `src/lib/map/load.test.ts`, `src/lib/fields.test.ts`, `src/lib/tidy.test.ts`

**Interfaces:**
- Produces: `backfillTextLinks(sb: SupabaseClient): Promise<{ added: number }>` in `src/lib/tidy.ts`. `listInteractions` returns only rows backed by words, one per (direction, other).

- [ ] **Step 1: Write failing tests**
  - `links.test.ts`: `"writes a text row even when the pair has a manual link"`: seed approved manual A→B and B→A; `syncTextLinks(sb, A, [linkTo B])`; expect a row `{source A, target B, origin "text", status "approved"}` exists and the manual rows are untouched.
  - `interactions.test.ts`: `"lists only interactions backed by words"`: approved rows A→B text, A→C manual, D→A ai, E→A text, plus A→B ai; expect others `[B out, E in]`, B once.
  - `map/load.test.ts`: `"draws only text links"`: manual and text rows; expect only the text one in `links`.
  - `fields.test.ts`: `"counts only text links between fields"`.
  - `tidy.test.ts`: `"backfill adds text rows for manual links whose note highlights the target"`: manual A→B with A's note containing a nodeLink to B, manual A→C without words, manual B→A where only A's note has words for B; expect `{ added: 1 }` and only A→B text inserted. Second call returns `{ added: 0 }`.
- [ ] **Step 2: Run them, expect FAIL**: `npx vitest run src/lib/links.test.ts src/lib/interactions.test.ts src/lib/map/load.test.ts src/lib/fields.test.ts src/lib/tidy.test.ts`
- [ ] **Step 3: Implement.**
  - `syncTextLinks`: drop the `joined` lookup and skip, and always write the text row.
  - `listInteractions`, `loadGraph`, `connectedFields`: add `.eq("origin", "text")` to the link queries; dedupe in `listInteractions` by `direction + otherId`.
  - `backfillTextLinks`: read approved non-text links, read the source notes' content, and use `extractLinks` to keep pairs whose source note highlights the target; skip pairs already having a text row, insert `{origin:"text", status:"approved", type_id: mentions, evidence}`.
  - Home page: run `backfillTextLinks` before `tidyState`.
- [ ] **Step 4: Run them, expect PASS** (same command), plus `npx playwright test e2e/pages.spec.ts -g "tidy|interactions"`.
- [ ] **Step 5: Commit** `feat(interactions): only interactions backed by words are shown`

### Task 2: Replace old samples automatically

**Files:** Modify `src/lib/samples.ts`, `src/app/page.tsx`. Test `src/lib/samples.test.ts`.

**Interfaces:** Produces `replaceOldSamples(sb): Promise<"replaced" | "kept" | "none">`.

- [ ] **Step 1: Failing tests**:
  - `"replaces old samples with the current ones"`: seed sample nodes plus a manual link between two of them; expect `"replaced"`, no manual links left, and the current sample count present.
  - `"keeps old samples when the user's own particle is inside one"`: expect `"kept"` and nothing deleted.
  - `"does nothing without old samples"`: expect `"none"`.
- [ ] **Step 2: Run, expect FAIL**: `npx vitest run src/lib/samples.test.ts`
- [ ] **Step 3: Implement.** If `hasOldSamples`, then `removeSamples` and `loadSamples`. Catch only the "Move your own particles out" error, and return `"kept"` for it. Home page: call it first (before `universe`), then compute the rest.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(samples): old samples are replaced on the home page`

### Task 3: Dark mode on every page

**Files:** Modify `src/components/AppShell.tsx`, `src/app/settings/page.tsx`, `src/app/globals.css`, `src/components/editor/NoteEditor.tsx` (BlockNoteView `theme`), plus every component with hard-coded light colours. Find them with `grep -rn "neutral-\|bg-white\|text-blue-\|blue-700" src/components src/app`: Interactions, Moves, NodeControls, Excite, NeutrinoPeek, link-picker, node-link, schema (math), file-blocks, Review, Tidy, FieldView. Test: `e2e/pages.spec.ts`.

**Interfaces:** Produces CSS classes later tasks use: `.gauge-pop` (floating panel: `--panel` bg, `--border`, shadow, rounded), `.gauge-code` styles for inline `code` in `.bn-editor`. Later tasks style new UI only with theme variables.

- [ ] **Step 1: Failing e2e** `"dark theme: a particle page has no light surfaces"`:
  - set `data-theme="dark"` (via the ThemeToggle) on a stamped quark with a link, an inline equation and a neutrino;
  - open the peek and the Interact picker;
  - for `main`, `.bn-editor`, the peek panel, the picker and `.bn-formatting-toolbar`, assert the computed background luminance is < 0.3 (helper `luminance(rgb)` in `e2e/helpers.ts`);
  - assert the editor text colour luminance is > 0.6.
  - Then switch to light and assert `.bn-editor` background luminance > 0.8.
- [ ] **Step 2: Run, expect FAIL**: `npx playwright test e2e/pages.spec.ts -g "dark theme"`
- [ ] **Step 3: Implement.**
  - Remove `.light-surface` from AppShell and Settings, and delete the CSS rule.
  - In `[data-theme=light]`, keep `--bg` as page colour. Set the writing area (`.bn-editor`, `main`) to `--bg-page: #fff` in light and `--bg` in dark.
  - `BlockNoteView theme={useTheme()}`, and map BlockNote's CSS variables (`--bn-colors-editor-background`, `-text`, `-menu-background`, `-menu-text`, `-tooltip-*`, `-hovered-*`, `-selected-*`, `-border`, `-side-menu`) to app variables in `globals.css`.
  - Give `.gauge-link`, `.gauge-neutrino`, `.gauge-suggestion` and `.gauge-flash` dark values.
  - Replace hard-coded light Tailwind colours with `var(--ink|--muted|--chip|--border|--panel|--accent)`.
  - PDFs and images unchanged.
- [ ] **Step 4: Run, expect PASS**, then `npx playwright test e2e/pages.spec.ts` (the page tests check colours).
- [ ] **Step 5:** Screenshot `docs/superpowers/screenshots/round5-dark.png`. **Commit** `feat(theme): particle pages follow the dark theme`

### Task 4: Move descriptions on hover only; arrow nudged right

**Files:** Modify `src/components/Moves.tsx`, `src/components/Interactions.tsx`. Test `e2e/pages.spec.ts` (`"moves: hadronize, deconfine, tunnel"`, extend it).

- [ ] **Step 1: Failing e2e assertions** in the moves test:
  - hover Deconfine and expect its description visible;
  - move the mouse to the title and expect no description;
  - expect the button to have no `title` attribute.
- [ ] **Step 2: Run, expect FAIL**: `npx playwright test e2e/pages.spec.ts -g "moves"`
- [ ] **Step 3: Implement.**
  - Each button gets `onMouseLeave` and `onBlur` that clear `help`. Remove `title`.
  - The description paragraph renders only when `help` is set (no `list[0]` fallback). Reserve its height (`min-h-[1rem]`) so the layout doesn't jump.
  - Interactions: the arrow span becomes `ml-2 w-3`.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `fix(moves): descriptions only while hovering a button`

### Task 5: Quark blocks as grey chips

**Files:** Modify `src/components/editor/particle-page.tsx`. Test `e2e/pages.spec.ts` (`"a hadron holds its quarks as blocks"`, extend it).

- [ ] **Step 1: Failing assertions**:
  - a quark block contains no `svg` (glyph);
  - its link has a non-transparent computed background;
  - its width is less than half the editor's width.
- [ ] **Step 2: Run, expect FAIL** (`-g "quarks as blocks"`).
- [ ] **Step 3: Implement.** Remove `ParticleGlyph`. Link classes become `inline-flex items-center gap-2 rounded-md bg-[var(--chip)] px-2 py-0.5 font-medium hover:bg-[var(--border)]`, keeping the inline style.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(hadrons): quark blocks are grey chips`

### Task 6: Toolbar: fitted Interact button and inline code button

**Files:** Modify `src/components/editor/link-toolbar.tsx`, `src/components/editor/schema.tsx` (switch off the code mark's backtick input rule, if BlockNote has one), `src/app/globals.css`. Test `e2e/editor.spec.ts` (new).

- [ ] **Step 1: Failing e2e**:
  - `"Interact sits inside the selection toolbar"`: select words. The Interact button's bounding box is within `.bn-formatting-toolbar`'s box, and its text width ≤ its box width.
  - `"inline code from the toolbar button"`:
    - select a word, click the button named "Inline code", and expect a `code` element with that word;
    - click again, and expect no `code`;
    - type `` `x` `` in a new paragraph, and expect the literal text with backticks and no `code`.
- [ ] **Step 2: Run, expect FAIL**: `npx playwright test e2e/editor.spec.ts`
- [ ] **Step 3: Implement.**
  - Interact: `Components.FormattingToolbar.Button` with `children` "↗ Interact" (BlockNote accepts `children` in place of `label`), `mainTooltip` kept, `className="bn-button gauge-interact"`, and CSS `width:auto; padding:0 8px; color: var(--accent)`.
  - Inline code: `<BasicTextStyleButton basicTextStyle="code" key="codeStyleButton" />`, placed after the strike button (splice into `getFormattingToolbarItems()` after the item with key `strikeStyleButton`). Its accessible name must be "Inline code": set via its tooltip or `aria-label`; if BlockNote's default is "Code", wrap it.
  - Backticks: find where the `code` style's input rule comes from (`grep -rn "inputRule" node_modules/@blocknote/core/dist`), and disable it (an extension override in `useCreateBlockNote`, or `_tiptapOptions`).
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(editor): inline code button; Interact fits the toolbar`

### Task 7: Inline maths box

**Files:** Create `src/components/editor/math-box.tsx`. Modify `src/components/editor/schema.tsx` (InlineMath render, Equation restyle), `src/components/editor/NoteEditor.tsx` (`mathItems`). Test `src/components/editor/math.test.tsx`, `e2e/editor.spec.ts`.

**Interfaces:** Produces `MathBox({ tex, isNew, onSave(tex: string), onCancel(), anchor: DOMRect })` and `renderTex(tex): { html: string } | { error: string }` (in `math.tsx`).

- [ ] **Step 1: Failing tests**
  - `math.test.tsx`: `"renderTex returns an error for bad LaTeX"` (`\frac{`), and `"renderTex renders good LaTeX"`.
  - e2e `"inline math: type LaTeX with a live preview beside it"`:
    - `/` → Inline math: a box appears with a focused input, and no browser dialog fires (fail on `page.on("dialog")`);
    - type `x^2`: the preview to the right of the input (its box `x` > the input's right edge) contains `.katex`;
    - Enter: the paragraph contains `.katex`, and the box is gone. Typing `a` lands after the equation;
    - click the equation: the box shows `x^2`. Change it to `y`, then Escape: still `x^2`;
    - `/` → Inline math then Escape: no `.katex` was added;
    - typing `$5 and $10` stays plain text.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.**
  - `InlineMath` render keeps an `open` state, initially true when `tex === ""` (new). When open, it portals a `MathBox` (`.gauge-pop`, fixed position under the equation's rect, flipping above if there's no room).
  - Input `font-mono`, preview beside it via `renderTex`, error in muted red.
  - Enter/blur saves with `updateInlineContent`. An empty save removes the node. Escape on a new equation removes it, and on an existing one closes.
  - After saving or removing, focus the editor with the cursor right after the equation (ProseMirror `TextSelection` at the node's end).
  - Empty equations show a grey "New equation" placeholder.
  - `mathItems`: Inline math inserts `{type:"math", props:{tex:""}}` with no prompt. Drop the `$`/`$$` aliases and subtext forms.
  - Equation block: restyle the textarea to match (`--chip` background, `--border`, mono).
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(maths): inline maths box with a live preview`

### Task 8: Hover card with the particle's location

**Files:**
- Modify `src/lib/links.ts` (`existingTargets`), `src/components/editor/node-link.tsx`, `src/components/editor/NoteEditor.tsx` (add picked targets to `existing`).
- Create `src/components/editor/hover-card.tsx`.
- Test: `src/lib/links.test.ts`, `src/components/editor/node-link.test.tsx`, `e2e/links.spec.ts`.

**Interfaces:**
- `ExistingTargets = Record<string, { level: NodeLevel; title?: string; symbol?: string | null; kind?: ParticleKind; path?: string[] }>`.
- `path` is ancestor titles, field first, excluding the target.

- [ ] **Step 1: Failing tests**
  - `links.test.ts`: `"existingTargets gives each target's kind and path"`: a field › hadron › quark › neutrino chain. For the neutrino, expect `{level:"detail", kind:"neutrino", title, path:[field, hadron, quark]}`.
  - `node-link.test.tsx`: `"hover card shows the path"`. Render `NodeLinkView` with a `card` prop, hover it, advance timers 300 ms, and expect the text `Field › Hadron › Quark`. Unhover: gone. A missing target gets no card.
  - e2e `"hovering highlighted words shows where the particle lives"`.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.**
  - `existingTargets` walks parents up to 4 levels with one `nodes` query per level, and sets `kind` with `kindOf`.
  - Hover card: a `.gauge-pop` portal under the words, with `ParticleGlyph`, kind word, title, symbol (`SymbolTex`) and path joined by ` › `.
  - It shows after 300 ms, and hides on leave of both the words and the card.
  - Targets picked or created in the session add `{ level, kind, title, path }` from the picker's result where known (title only otherwise).
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5: Commit** `feat(links): hover highlighted words to see where the particle lives`

### Task 9: Tabs block (spike first)

**Files:**
- Create `src/components/editor/tabs.tsx` (the `tabs` and `tab` specs plus the bar).
- Create `src/lib/tabs-shape.ts` (`ensureTabsShape`).
- Modify `schema.tsx`, `NoteEditor.tsx` (slash item, repair), `globals.css`.
- Test: `src/lib/tabs-shape.test.ts`, `src/lib/links.test.ts`, `e2e/editor.spec.ts`.

**Interfaces:**
- Produces `ensureTabsShape(content: unknown[]): { content: unknown[]; changed: boolean }`.
- Produces `tabsBlock(titles: string[]): Block` (each tab with one empty paragraph).
- Block types: `tabs` (no props, `content:"none"`), and `tab` (`title` prop, `content:"none"`).

- [ ] **Step 1: Spike** (throwaway branch-local commit, not kept unless it works).
  - Render `tabs` → `tab` children.
  - Hide inactive `tab` blocks with CSS keyed on a `data-open` attribute that the tabs block sets on its own `.bn-block-outer` element. Remove the children indent.
  - Check by hand in the browser: typing, Enter, Tab/Shift-Tab, paste, undo inside a tab, and switching tabs.
  - If hiding or editing can't be made to work, **stop and ask the user** (per spec). Ledger the outcome.
- [ ] **Step 2: Failing tests**
  - `tabs-shape.test.ts`:
    - `"leaves a document without tabs unchanged"` (`changed:false`, deep-equal);
    - `"moves a stray block inside tabs into the last tab"`;
    - `"unwraps a tab outside tabs"`;
    - `"removes an empty tabs block"`;
    - `"keeps quark blocks and neutrino lines where they are"`.
  - `links.test.ts`: `"extractLinks finds links inside tabs"` (nested 3 deep).
  - e2e `"tabs: switch, rename, add, delete; links inside count"`:
    - `/tabs` gives tabs Definition/Example/Proof;
    - type in Example, switch to Proof (Example text hidden), and reload: still on Proof;
    - double-click Proof and rename it to Lemma;
    - + adds "New tab";
    - × on a non-empty tab asks first (accept);
    - Interact words inside a tab, and expect them in the Interactions summary;
    - ⌘Z right after switching tabs undoes the last typing, not the switch.
- [ ] **Step 3: Run, expect FAIL.**
- [ ] **Step 4: Implement.**
  - Tabs bar: names, underline on the open one, double-click to rename in place (Enter/blur saves, Escape cancels, empty reverts), + to add, × on hover with `confirm` if the tab has content, and removing the last tab removes the block.
  - The open tab is a React state seeded from `localStorage` `gauge:tab:<id>`, clamped to the range, defaulting to 0.
  - Slash item "Tabs" (aliases tab, tabs) inserts `tabsBlock(["Definition","Example","Proof"])` and puts the cursor in the first tab's paragraph.
  - Run `ensureTabsShape` in the open-time repair (before `ensureQuarkBlocks`), and after edits in the `onChange` handler (only `replaceBlocks` when `changed`).
- [ ] **Step 5: Run, expect PASS**, plus `npx playwright test e2e/pages.spec.ts -g "hadron|neutrinos"`.
- [ ] **Step 6: Commit** `feat(editor): tabs inside a note`

### Task 10: Side contents strip

**Files:** Create `src/components/editor/contents-strip.tsx` and `src/lib/headings.ts`. Modify `NoteEditor.tsx`. Test `src/lib/headings.test.ts`, `e2e/editor.spec.ts`.

**Interfaces:** `headingsOf(content: unknown[], openTab: (tabsId: string) => number): { id: string; text: string; level: 1|2|3 }[]`. It skips headings inside closed tabs.

- [ ] **Step 1: Failing tests**
  - `headings.test.ts`: `"lists headings in order with levels"`; `"skips headings in closed tabs"`; `"includes headings in the open tab"`.
  - e2e `"contents strip: lines per heading, hover names, click jumps"`:
    - with three headings and a long body, the strip has 3 lines;
    - hover shows the 3 names;
    - click the third, and its block is in view with `.gauge-flash`;
    - with one heading, there's no strip;
    - at a 1000 px window width, there's no strip.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement.**
  - The strip is fixed to the right edge, vertically centred. Line widths are 16/12/8 px for H1/H2/H3, in `--muted`; the current heading's line is in `--ink`. It's hidden under 1100 px.
  - Hover opens a `.gauge-pop` list indented by level. Click scrolls `[data-id=<id>]` into view and adds `.gauge-flash` for 1.2 s.
  - It recomputes on editor change and tab switch. The tabs component dispatches `gauge:tab-changed`.
  - The current heading is found with a scroll listener, `requestAnimationFrame`-throttled.
- [ ] **Step 4: Run, expect PASS.**
- [ ] **Step 5:** Screenshot `docs/superpowers/screenshots/round5-tabs-contents.png`. **Commit** `feat(editor): side contents strip from the headings`

### Task 11: Full suite

- [ ] Run `npm test` and `npm run e2e`, saving the output to the workspace. Expected: all pass. Fix any failures with a test first.
- [ ] Run `npx tsc --noEmit` and `npx eslint src e2e`. Expected: clean.
- [ ] Commit any fixes. Write the ledger, then the final Opus review per executing-plans.
