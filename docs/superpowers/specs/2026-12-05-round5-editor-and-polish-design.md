# Gauge — round 5: editor and polish (design)

Date: 2026-12-05. Follows `2026-12-05-text-first-interactions-design.md` (round 4, built and merged).
That design's "project 2, editor" is this round. "Project 3" (map, sidebar, structure) is round 6.
Decided with the user in conversation. "My call" marks choices the user handed over, or that a
builder could settle without changing what gets built.

## Why

The user studies by writing in Gauge. After round 4, they listed 13 changes. Most are things the
earlier design had already planned for later. Some fix round 4's own work. This round makes the
writing screen feel finished and Notion-like: a dark page, nicer maths, inline code, tabs, a side
contents strip. It also fixes round 4 rough edges: stuck descriptions, a toolbar button that
spills out, quark blocks that look like bullets, and interactions with no words behind them.

## The user's 13 changes, and where each goes

- **Round 5 (this design):** 1 dark mode, 2 (only the part about descriptions staying after the
  cursor leaves), 3 hover location, 4 arrow position, 5 quark blocks, 6 tabs, 7 side contents
  lines, 8 every interaction has words, 9 inline code, 10 Interact button, 11 inline maths.
- **Round 6 (later design):** 2 (⌘Z undo of moves and drag conversions; not renames, colours or
  deletes), 12 sidebar ⋯ menu, 13 drag any particle (neutrinos too) onto another, with a
  confirmation when its kind changes. Plus the rest of the old project 3.

The user approved this split.

## Goals

### 1. Dark mode on particle pages (item 1)

"The whole page should be dark theme."

- Today `AppShell` wraps every page in `.light-surface`, which forces light colours whatever the
  theme. Settings does the same. Remove both, so pages follow the theme set on `<html>`
  (`data-theme`), like the home screen and the map already do.
- The editor follows too: BlockNote's own theme is set from `useTheme()` (light or dark), and its
  colours come from the app's `--bg`, `--ink`, `--muted`, `--border`, `--chip`, `--panel`.
- Everything on a particle page must read well in both themes: breadcrumb, kind line, title,
  Moves, Interactions, the editor and its menus and toolbars, in-text links (`.gauge-link`), neutrino
  highlights (`.gauge-neutrino`), suggestion underlines, the flash, the neutrino peek, the link
  picker, the hover card (goal 3), tabs (goal 6), the contents strip (goal 7) and the field screen.
  Review, Tidy and Settings follow as well. Hard-coded light colours (`text-neutral-*`,
  `bg-white`, `hover:bg-neutral-100`, `text-blue-700`…) become theme variables or `dark:` pairs.
- **The light theme keeps working.** The theme toggle switches the whole app.
- **My call:** PDF pages stay as they are (white paper), and so do images.
- **My call:** the light theme's page background stays white for the writing area. The variables
  differ by surface only where today's `.light-surface` already differs from `[data-theme=light]`.

### 2. Move descriptions show only while hovering their button (item 2, first part)

- Today the description is set on a button's mouse-enter or focus, and only cleared when the
  cursor leaves the whole row. So it stays after leaving a button.
- New: it shows while the cursor is on that button (or it has keyboard focus), and goes when the
  cursor leaves the button or it loses focus. The browser `title` tooltip is dropped, so only one
  description shows.

### 3. Hovering highlighted words shows where the particle lives (item 3)

- Hovering an in-text link (to a particle, or to a neutrino) shows a small card under the words,
  after a short pause (my call: about 300 ms), and hides when the cursor leaves the words or the card.
- The card shows the particle's glyph and kind, its title (with its symbol if it has one), and its
  path: **Field › Hadron › Quark** (only the levels it has). A deleted target keeps today's
  "Particle was deleted" look and gets no card.
- Data: the server already sends the editor the set of existing link targets (`existingTargets`,
  with each target's level). It also sends each target's title, symbol, kind and ancestor titles.
  Targets added while writing (Interact → pick or create) get their path from the picker's result.
  **My call:** a target with no path yet shows just its title and kind.
- The card is read-only. Clicking the words keeps today's behaviour (open the particle, or the
  neutrino peek).

### 4. The arrow in the interactions summary sits a little further right (item 4)

- In the Interactions summary at the top of a page, the → / ← arrow moves a little right.
  **My call:** about 8 px, keeping the names lined up with each other.

### 5. Quark blocks look like Notion page links, not bullets (item 5)

- Today a quark block in a hadron's note shows a round particle glyph, the title and the symbol.
  The round glyph makes it look like a bullet point.
- New: no glyph. The block is a grey, Notion-like page link: a light grey background (`--chip`)
  sized to its content, rounded corners, the title in medium weight, then the symbol. It is
  slightly darker on hover. Clicking still opens the quark. It reads well in both themes.
- **My call:** a small page outline icon in muted grey goes before the title, as in Notion. It is
  square, so it does not read as a bullet. Drop it if it still looks like a bullet.

### 6. Tabs inside a note (item 6)

A block with tabs, e.g. Definition / Example / Proof. Each tab holds ordinary note blocks.

- **Adding it:** the `/` menu has **Tabs** (aliases: tab, tabs). It inserts a tabs block with three
  tabs named Definition, Example, Proof. Each starts with one empty paragraph, and the cursor goes into
  the first tab.
- **Using it:** a bar of tab names. Clicking a name shows that tab's blocks and hides the others.
  The active tab is underlined. **My call (after the builder check):** switching tabs is not an
  edit. Which tab is open is kept in the browser (per tabs block id), not in the note, so a switch
  doesn't autosave, re-sync links or add a ⌘Z step. A new or unknown tabs block opens on its first tab.
- **Renaming:** double-click a tab name to edit it in place. Enter or clicking away saves it.
  Escape cancels. An empty name goes back to the old one.
- **Adding a tab:** a **+** at the end of the bar adds "New tab" and opens it with the name being edited.
- **Removing a tab:** an × appears on hover of a tab name. A tab with content asks first ("Delete
  tab "Proof" and its contents?"). Removing the last tab removes the whole tabs block.
- **Content in tabs is ordinary note content.** Highlighted words inside a tab are interactions
  like any others. Links, neutrinos, maths, headings and quark blocks all work there. Text search
  and saving treat it like any other block.
- **Approach (my call, see Approaches):** the tabs are stored as real nested blocks in the note:
  a `tabs` block whose children are `tab` blocks (each with a `title` prop and no inline
  content). The open tab is view state (above), not a prop. Each `tab`'s children are that tab's
  content. The `tabs` block draws the bar. Hidden tabs are hidden with CSS. BlockNote's usual
  indent for children is removed inside a tabs block.
- **Keeping the shape:** a repair runs when the note opens and after edits. It works like
  round 4's `ensureQuarkBlocks`. A non-`tab` block that ends up directly inside a `tabs` block
  moves into the active tab. A `tab` block outside a `tabs` block is replaced by its children. A
  `tabs` block with no tabs is removed. A remembered open tab past the end becomes the last tab.
  Indenting or un-indenting with Tab / Shift-Tab inside a tab must not break out of it
  (the repair catches what slips through).
- This is the riskiest item: BlockNote has no built-in tabs. **My call:** the builder starts with a short
  spike to prove the nested-blocks approach (hiding inactive tabs, typing and nesting inside a
  tab, copy and paste, undo) before building the rest. If it can't work, stop and come back
  to the user rather than switching approach silently.

### 7. A side contents strip from the headings (item 7)

"Lines just like Notion, which act as a mini table of contents."

- On a particle page with **two or more headings**, a column of short horizontal lines sits at the
  right edge of the window, vertically centred. There is one line per heading, and lines for smaller
  headings are shorter (H1 longest, H3 shortest).
- **Hover** the strip: it opens into a small panel listing the heading names, indented by level.
- **Click** a name (or a line): the page scrolls to that heading and flashes it (`.gauge-flash`).
- The line for the heading you're reading (the last heading above the top third of the window)
  is darker.
- It updates as headings are added, renamed or removed.
- **My call:** headings inside a hidden tab are left out. They appear when their tab is opened.
- **My call:** hidden on narrow windows (under about 1100 px), where it would cover the text.

### 8. Every interaction shown has words behind it (item 8)

"If I see an interaction from the current page to another, there must be a highlighted word in
that page corresponding to that interaction."

- **Cause found:** the user's database holds only the sample particles, and they are the *old*
  samples. 14 of their approved links are hand-made (`origin` `manual`), with no words. The
  Interactions summary (`listInteractions`) lists approved links of every origin.
- **The rule:** an interaction is shown only if it is backed by highlighted words: an approved
  link with `origin` `text`, which `syncTextLinks` keeps in step with the words in the source note.
  - The Interactions summary on a particle page shows only these, both ways.
  - The map's lines and "most connected" count only these (`map/load.ts`, `fields.ts`'s connections).
  - Hand-made links and AI links without words are not shown anywhere except the Tidy screen,
    which already offers "Turn into words" or "Delete" for them.
  - **Found by the builder check:** `syncTextLinks` today skips writing a `text` row when the pair
    already has an approved `manual` or `ai` link (either direction). So some interactions that do
    have words have no `text` row, and a plain `origin = 'text'` filter would hide them.
    **My call:** `syncTextLinks` always writes the `text` row for words A → B, whatever else links
    the pair. A one-off backfill (idempotent, run with the existing tidy check on the home page)
    adds the missing `text` rows for every note: for each approved `manual`/`ai` link A → B whose
    note A highlights B. Direction is strict: words in A pointing at B back A → B only, never B → A.
    One line per (source, target) is shown, so an `ai` row plus a `text` row for the same pair shows once.
- **Old samples:** the home page already knows when the samples are the old ones (`hasOldSamples`).
  Opening the home page then replaces them with the current samples (remove, then load), once.
  The current samples have no hand-made links. Only rows flagged `is_sample` are touched.
  **Decided by the user (after the builder check):** replace them, even though this throws away
  anything written in sample notes, neutrinos added to samples and links to sample particles
  (those show as "Particle was deleted"). The only exception: `removeSamples` already refuses when
  the user has made their own particles under a sample particle. Then the home page doesn't replace
  them, and the existing "replace samples" control stays for the user to use.

### 9. Inline code from the selection toolbar (item 9)

- The selection toolbar gets an inline code button (`</>`), next to bold / italic / underline /
  strike. It toggles BlockNote's `code` style on the selected text, and is shown as on when the
  selection is code.
- Inline code reads well in both themes: monospace (`--font-mono`), a light `--chip` background,
  small padding, rounded.
- **Only the button makes inline code** (user's decision): select text, click the button. Typing
  backticks does nothing special. If BlockNote turns `` `x` `` into code by itself, that is switched off.

### 10. The Interact button fits inside the toolbar (item 10)

- Today it's a toolbar *icon* button with a text label stuffed into the square icon slot, so the
  text spills out of the toolbar.
- New: a text button the same height as the other toolbar buttons and as wide as "↗ Interact"
  plus padding. It sits inside the toolbar's border with the same spacing as its neighbours, in
  the accent colour, in both themes. It keeps its tooltip ("Interact: point these words at a
  particle") and what it does.

### 11. Inline maths like Notion (item 11)

"It gives a pop-up for me to type the LaTeX, this is a bit ugly." The user wants a mini typable
place to enter the LaTeX, with the preview beside it, like Notion.

- **Only two ways in, both from the `/` menu:** `/` → **Inline math** and `/` → **Equation**.
  No typed shortcuts: `$…$` and `$$` do nothing special, and there is no maths button in the
  selection toolbar (user's decision). The `/` items' subtexts and search aliases drop the
  `$…$` / `$$…$$` forms.
- No browser `prompt` anywhere.
- **Inline math:** choosing it inserts an empty inline equation and opens a small box right at it, at once:
  a single-line monospace input for the LaTeX with **the rendered preview beside it** (to its right),
  updating as you type. While it doesn't parse, the preview shows the KaTeX error in muted red.
  Enter or clicking away saves, and the cursor goes back into the text right after the equation.
  Escape cancels: a new equation is removed, an existing one keeps its old LaTeX. Saving an empty input removes it.
- **Editing:** clicking an inline equation in the text opens the same box with its LaTeX.
- **My call:** the box floats just below the equation's line, starting at its left edge, so it
  doesn't cover the line being written. It flips above when there's no room below.
- **Equation (display block):** keeps its current editor (textarea with the preview under it),
  restyled to match the inline box's look and both themes.

## Non-goals

- Round 6 items: ⌘Z undo of moves and conversions, the sidebar ⋯ menu, dragging particles to
  convert them, and the rest of old project 3 (map symbols, symbol picker, more field colours,
  nested field view, removing the sidebar ↑/↓).
- No new database tables. Tabs live inside the note's JSON. Item 8 changes only which rows are read.
- No change to how interactions are created (round 4's Interact flow stays).

## Anti-goals (would make this a failure even if it works)

- An existing note loses content, or a note saved before this round opens differently (except for the
  quark blocks' new look).
- Highlighted words inside a tab don't count as interactions, or the round 4 repairs
  (`ensureQuarkBlocks`, `ensureNeutrinoLines`) misbehave on notes with tabs.
- Dark mode leaves pale boxes or unreadable text anywhere on a particle page, or the light theme breaks.
- The maths box or hover card steals focus while typing, or `$` typed in text turns into maths.
- The Interactions summary hides an interaction that does have words.

## Constraints

- Next.js 16 (read `node_modules/next/dist/docs` before writing Next code, per `AGENTS.md`),
  Supabase, BlockNote 0.57, Tailwind 4, KaTeX.
- Tests first. Vitest for pure logic (filters, repairs, heading extraction, path building). Playwright e2e against the live Supabase for what the user sees, with stamp-named rows
  removed by `cleanup`.
- Keep test runs small: only the area being touched while building, the full suite once at the end.
  Few screenshots.
- No `supabase db push` or merge without asking the user. None is expected for this round.

## Approaches

**Overall shape.** Considered (a) one round with all 13 changes, (b) two rounds split by area,
(c) one round per item. The user picked (b): round 5 is editor and polish, round 6 is structure
(undo, sidebar menu, drag conversion). Each round is a size that can be reviewed in one go, and
the two touch different parts of the app.

**Tabs (my call).**
1. *Real nested blocks* (`tabs` → `tab` → content), with CSS hiding inactive tabs. Content stays
   ordinary note blocks: links inside are found by `syncTextLinks`, saved by autosave, searched,
   and handled by undo and copy/paste. The cost is keeping the shape right when the user indents,
   pastes or deletes, handled by the repair. **Chosen.**
2. *A small editor per tab*, stored as JSON in a prop. Simpler to show, but each tab is a separate
   editor: links inside wouldn't be seen by `syncTextLinks` or the repairs without extra work,
   undo is per tab, and the main toolbar and `/` menu don't reach it. That works against goal 8.
3. *Tabs as headings with a toggle view*. Doesn't give real tabs.

**Inline maths (my call).** A popover anchored to the equation (React, positioned under it) rather
than a BlockNote side menu or a modal. That's the Notion behaviour the user described.

**Item 8 (my call).** Filter by `origin = 'text'` when reading, rather than re-reading notes to
find words each time. Once `syncTextLinks` always writes text rows and the backfill has run, the
origin is a reliable stand-in for "has words" and costs nothing extra on each page view.

## Left to the builder

- Exact colours for dark mode, within the existing variables. Add variables if needed, keep
  names in the current style.
- Hover card and maths box placement details (flip above when there's no room below), and
  the pause length.
- How the contents strip finds the current heading (scroll listener or IntersectionObserver).
- Test names and the split into tasks.
