# Round 6: structure (undo, sidebar menu, drag to convert, field outline)

Follows `2026-12-05-round5-editor-and-polish-design.md`, whose non-goals list this round.

## Why

The user reorganises their notes often: a quark turns out to be its own topic, a lepton belongs
in a hadron, a neutrino deserves a page. Today that is slow (moves only from a particle's own page,
no neutrino can be dragged), risky (a wrong move can't be undone), and a field's page doesn't show
its whole shape. Success: the sidebar is where structure is changed, every change can be taken
back with ⌘Z, and a field's page shows everything in it at a glance.

## The user's words (from the earlier lists)

- "for deconfine, and the other actions, you havent made them able to undo using command z"
- "for the sidebar in main page, put a 3 dot button which allows for multiple actions (like
  notion), the add new (+) should be in it, there should be a delete (highlighted red), there
  should be a rename option and also their symbols."
- "i notice i cant drag neutrinos. Also, allow the conversion of any particle to any particle by
  dragging, if it incurs a change in type, then give a popup / confirmation which displays what
  particle is being changed to what particle. and the user can confirm."
- "you can remove the up and down button in the panel ... since there is already the ability to
  drag things around."
- Field page: "show all the hadrons, particles, and neutrinos ... in a toggle", to "see the whole
  field's structure at a glance and i can click into it".

## Decisions made with the user

- Undo covers moves (deconfine, confine, hadronize, tunnel) and sidebar drops. Not renames,
  colours, symbols or deletes.
- Undo lives in the browser tab (approach A below): lost on reload. No database change.
- Converting by drag happens only in the sidebar. The map stays for arranging.
- A drop whose dragged particle has children that can't live under its new kind is refused
  (option B), with a message saying what to move out first. Nothing changes.
- The field outline: an indented outline, closed by default, every name a link (layout approved:
  `▸ Everything in this field · 14`, then hadrons with their quarks, leptons, neutrinos under
  whatever holds them).

## Goals

### 1. Dragging in the sidebar

- Every row can be dragged except fields (fields keep their current place; my call: a field
  dropped into something would need its whole contents converted, which option B refuses anyway).
- **Drop on the middle of a row:** the particle goes inside that row's particle.
- **Drop on the top or bottom edge of a row:** the particle goes into that row's parent, just
  before or after it (today's reorder, now also across parents).
- A drop indicator shows which: a line above/below for edges, a highlighted row for "inside".
  A field row has no edges to drop on (nothing but fields lives at the top level).
  Rows that can't take it (a neutrino's middle, the particle itself, anything inside the dragged
  particle) show no indicator and refuse the drop.
- **The new kind** follows from where it lands (`kindOf(level, parentLevel)`):

  | Lands in | hadron | quark | lepton | neutrino |
  |---|---|---|---|---|
  | a field | hadron | lepton | lepton | lepton |
  | a hadron | quark | quark | quark | quark |
  | a quark or lepton | neutrino | neutrino | neutrino | neutrino |
  | a neutrino | refused | refused | refused | refused |

  A hadron landing in a field stays a hadron; anything else landing in a field is a lepton.
- **Children (option B):** after the drop the dragged particle's children must still fit under
  its new kind (`kindsUnder`). If any don't, the drop is refused with e.g. "Move its 3 quarks out
  first." A hadron that holds only neutrinos may become a quark (quarks hold neutrinos).
- **Confirmation:** when the kind changes, a dialog says "Quark Span → Lepton Span" (with glyphs)
  and "in E2E Field" (where it lands). Confirm or Cancel. Same kind (a reorder, a quark to another
  hadron): no dialog.
- After the drop the particle's position on the map is cleared (as today's moves do), so the map
  lays it out in its new home.

### 2. ⌘Z undo

- Every move (the four buttons on a particle's page) and every sidebar drop returns what it
  changed: for each touched particle its old `parent_id`, `level`, `sort_order`, `x`, `y`,
  `pinned`, and what they became.
- The tab keeps a list of these (my call: last 20). ⌘Z (Ctrl+Z off Mac) takes the latest one and
  asks the server to put the old values back.
- **Safety:** the server first checks every touched particle still has the values the move set.
  If not (renamed is fine; moved again, deleted or converted since), nothing is restored and a note
  says "Can't undo: Span has changed since."
- ⌘Z does nothing here while focus is in a text box, the note editor or any editable field:
  the editor's own undo keeps working as now.
- **The note:** after each move, a small note at the bottom of the screen: "Deconfined Span ·
  ⌘Z to undo" (and after undo: "Undone"). It fades after a few seconds.
- Undo of a quark leaving a hadron puts the quark back; its block in the hadron's note comes back
  at the end of the note (round 4's repair), not where it was. My call: accepted.

### 3. ⋯ menu on each sidebar row

- A ⋯ button on hover (and keyboard focus) replaces the + button. It opens a menu:
  - **Add hadron / Add lepton / …**: one item per kind that fits inside (`kindsUnder`), opening
    the existing "New …" box.
  - **Rename**: the row's name becomes a text box in place; Enter saves, Escape cancels.
  - **Symbol**: a small box like the inline maths box: type LaTeX, preview beside it, Enter or
    Done saves, Escape cancels, empty removes the symbol.
  - **Delete** (red): asks first ("Delete Span, its notes and attached files?"), keeps today's
    rule (a particle with things inside can't be deleted; the message says so).
- The ↑/↓ buttons are removed.
- The menu closes on Escape, on a click outside, and after an action.

### 4. Field page outline

- A section "Everything in this field · N", closed by default, below Leptons. Open/closed is
  remembered per field in this browser.
- Inside: an indented outline of every particle in the field, in sidebar order: hadrons with
  their quarks and neutrinos, then leptons with their neutrinos. Each line: glyph, name, link.
  Neutrino links open their peek (`/node/{neutrino}` already redirects).
- Built from data the page already loads plus one query for the field's descendants (no N+1).

## Non-goals

- Renames, colours, symbols and deletes aren't undoable. No redo.
- No undo history across reloads or devices.
- No converting by dragging on the map. Map symbols-only-on-cards and more field colours: later.
- Dragging fields into anything.

## Anti-goals (a failure even if it works)

- A drop or undo leaves a particle where its kind doesn't fit (a quark under a field, anything
  under a neutrino), or loses a particle, a note or a child.
- ⌘Z in the note editor undoes a move instead of text, or a move instead of a later, different move.
- An undo silently overwrites a change made after the move.
- A misplaced drop happens without the user seeing what it will do (kind change without dialog).

## Constraints

- Next.js 16 (read `node_modules/next/dist/docs` before writing Next code, per `AGENTS.md`),
  Supabase, React, Tailwind 4. No new libraries (HTML drag and drop, as today).
- No database change and no `supabase db push`. No merge without asking.
- Tests first. Vitest for the rules (new kind, children fit, undo check); Playwright e2e for the
  sidebar drag, the dialog, ⌘Z, the ⋯ menu and the outline. Small test runs while building; the
  full suite once, on a production build, at the end.

## Approaches

- **Undo, A (chosen):** kept in the browser tab; each move returns before/after values; a
  `restore` action checks and puts them back. No migration.
- **Undo, B:** a history table in the database; survives reloads and devices but needs a
  migration, a push and clean-up. Not worth it for undoing recent moves.
- **Drag children, A:** bring them along, flattened. **B (chosen):** refuse with a message.
- **Where to convert:** sidebar and map, or sidebar only (chosen; a crowded map makes stray drops easy).

## Left to the builder

- One server function for a sidebar drop (`place(id, parentId, beforeId)`) that checks the rules,
  writes, and returns the undo record; the four moves return the same record shape.
- Exact drop zones (e.g. top/bottom quarter of a row = edge), indicator styles, menu styling in
  both themes, the note's position and timing.
- How the outline query is shaped.
