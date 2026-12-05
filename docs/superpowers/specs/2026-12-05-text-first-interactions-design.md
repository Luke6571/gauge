# Gauge — text-first interactions and neutrinos (design)

Date: 2026-12-05. Follows `2026-12-05-particles-and-interactions-design.md` (rounds 1–3 are built and merged).
Decided with the user in conversation. "My call" marks choices the user handed over or that a builder could settle.

## Why

The user studies by writing. A connection between two ideas should exist because the text says so —
words in one note pointing at another particle — not because a line was drawn somewhere. Small
supporting facts (neutrinos, e.g. "2×2 determinant" inside *Characteristic polynomial*) belong
*in the sentence where they come up*, opened in place like Notion's side peek, not as separate
screens or a list at the top. Hadrons should read like Notion pages that hold their quarks as
sub-pages.

## The user's change list, and where each goes

The user asked for 18 changes. They split into three projects, built in this order, each with its
own plan and review:

1. **Text-first interactions and neutrinos** (this design): items 2, 3, 6, 8, 10, 18, plus the
   `/quark` and `/neutrino` commands and making the samples consistent.
2. **Editor** (later design): 1 dark mode in particle screens, 14 Notion-like inline maths,
   15 inline code from the selection toolbar, 16 **tabs inside a note** (a block with tabs, e.g.
   Definition / Example / Proof), 17 a side table of contents (lines per heading; hover shows
   names; click jumps).
3. **Map, sidebar, structure** (later design): 4 symbols only in the map's hover/selected cards
   (not on the canvas) + a symbol picker beside the LaTeX box, 5 more field colours in a pop-up,
   7 **⌘Z undo of moves and drag conversions** (not renames/colours/deletes), 9 the field screen
   can show nested quarks and neutrinos (toggle), 11 remove the sidebar ↑/↓ buttons, 12 drag any
   particle (neutrinos too) onto another in the sidebar to move it, with a confirmation when its
   kind changes, 13 a ⋯ menu per sidebar row (add, rename, symbol, delete in red).

## Goals (project 1)

1. **Every interaction comes from highlighted words.** A particle's interactions are exactly the
   links its note's text makes (out) and the links other notes' text make to it (in).
   - The **summary at the top** of a particle stays: one line per interaction, → out / ← in, the
     other particle's glyph and name, drawn in its interaction kind's colour (strong /
     electromagnetic / weak). **No kind names, no legend, no "by hand / in text / suggested"
     tags** (item 8). My call: clicking an out line scrolls to and flashes its highlighted words;
     clicking an in line opens the other particle.
   - **Removed:** the Interactions list's **+ Add** and remove buttons, the map's Shift-drag and
     ⤳ Interact button, and the map card's text about Shift-drag.
   - **Existing hand-made interactions** (`origin` `manual`, plus any approved `ai` row without
     words) are listed for the user on a one-off screen with two choices: **Turn into words**
     (default — a line is added at the end of each source note with the other particle's name
     highlighted, so nothing is lost and the user can move it) or **Delete**. Saying neither keeps
     them until the user decides. Fields connect only through their particles (no field-to-field rows; the map's
     zoomed-out Higgs lines and "Most connected" already work this way).
   - Claude's suggestions (Review page) keep working: accepting one already writes words into the
     source note, so the rule holds.
2. **"↗ Link" becomes "Interact"** (item 2). Highlight words → Interact → search particles by name.
   If nothing matches, **create** one from the typed name (item 3):
   - **Neutrino** — under the particle whose note this is (quark, lepton **or hadron**).
   - **Lepton** — in this particle's field.
   - **Quark** — choose which hadron (search, this particle's own hadron first), or type a new
     hadron name to create it in this field.
   The highlighted words then point at the new particle.
3. **Neutrinos live in the text** (items 2, 6).
   - The Neutrinos section (round 3's quick neutrinos) is removed.
   - Words pointing at a neutrino are drawn as a **highlight** (different from an ordinary
     interaction link). Clicking opens a **side peek**: a panel from the right with the neutrino's
     name, symbol and its **own editable note**. Esc or ✕ closes it. Any note may point at any
     neutrino; it opens the same peek (it still belongs to its parent).
   - A neutrino has **no screen of its own**. Opening one from the map, ⌘K, the sidebar or a URL
     goes to its parent's screen with the peek open (`/node/{parent}?peek={neutrino}`).
   - `/neutrino` in any note: asks for a name inline, creates the neutrino under this particle,
     and inserts the name as highlighted words at the cursor.
   - **Existing neutrinos without words:** a line is added at the end of the parent's note with the
     neutrino's name highlighted, so the user can move it (one-off, during the migration step).
   - A neutrino peek has no Moves, Excite, or sub-items; it shows its interactions summary.
   - **Every highlight of a neutrino is a weak interaction**, including in its own parent's note
     (user's decision): parents' summaries and the map show a weak line to each of their neutrinos.
   - Inside a peek, Interact's "create neutrino" and `/neutrino` create the new neutrino under the
     **peeked neutrino's parent** (a neutrino holds nothing) — my call.
4. **Hadrons hold their quarks as page blocks** (item 18).
   - A new block type, **particle page block**: the quark's glyph, name and symbol on one line;
     click opens the quark. It can be moved anywhere in the hadron's note like any block.
   - **Every quark of the hadron must appear** as a block. On opening a hadron, a quark with no
     block gets one appended at the end. Deleting a block does not delete the quark; it comes back
     at the end next time (until the quark is moved out or deleted). A block whose quark has left
     the hadron is removed on open.
   - `/quark` in a hadron's note asks for a name and creates the quark with its block there.
   - (Leptons belong to fields, which have no notes; they stay on the field screen.)
   - The hadron screen has no separate quark list: the blocks are the list. The blocks' order in
     the note is the reading order only; `sort_order` (sidebar, map, field screen) stays separate —
     my call (one write per block move would fight the sidebar's drag order).
   - **Hadronize** (round 3 move) now keeps the quark's neutrinos as **the new hadron's neutrinos**
     (user's decision; hadrons may hold neutrinos). It becomes one update, so the "finish a
     half-done Hadronize" offer (a hadron with neutrinos) is removed.
5. **Fields are not interaction targets**: Interact's search leaves fields out. Existing words
   that point at a field are listed on the same one-off screen and become plain text — my call.
6. **Samples rewritten** (a user who has the old samples loaded is told to Remove and Load them
   again; old sample rows are not shown on the hand-made screen — my call) so every interaction comes from words in their notes, neutrinos appear as
   highlights inside their parents' sentences, and hadrons hold quark blocks.

## Non-goals

- Projects 2 and 3 above.
- Changing how Claude suggests links (beyond the vocabulary).
- Map look changes other than removing Shift-drag.

## Anti-goals

- An interaction that no words explain.
- Losing a user's neutrino or quark because its words or block were deleted (the particle stays;
  it is just re-attached at the end).
- Silently deleting hand-made interactions (list first, ask once).

## Data changes

- **Migration 0008**: the level trigger allows a `detail` (neutrino) directly under a `topic`
  (hadron). Needs `supabase db push` — ask the user first.
- Hand-made rows are deleted by an app action after confirmation, not by the migration.
- No new tables. Page blocks and neutrino highlights live in the note's BlockNote JSON:
  highlights are the existing node-link inline content; page blocks are a new block type with
  `{ nodeId }`. Page blocks are **not** interactions (containment is already in `parent_id`).

## Approaches considered

**Where neutrino highlights and quark blocks live.** (a) In the note's own content, reusing the
existing node-link inline (highlight = a node-link whose target is a neutrino) and a new page block;
saving already derives interactions from node-links. (b) A separate table of highlights and block
positions. → **(a)** (the user agreed): one source of truth; (b) would duplicate what the text
records and could drift.

**Neutrino viewing.** (a) Side peek only; their screen redirects. (b) Keep full screens and add a
peek. → **(a)**: the user wants neutrinos viewable only in this form.

## Left to the builder

The peek's width and animation; the highlight's exact colour (must work in both themes); the
create-step layout inside the Interact picker; how the confirm screen for deleting hand-made
interactions looks; the sample text.
