# Gauge — creating particles and interactions (design)

Date: 2026-12-05. Follows `2026-12-05-field-theory-map-design.md` (the map is built and merged).
Decided with the user in conversation; "my call" marks choices the user handed over.

## Why

The map now speaks physics (fields, hadrons, quarks, leptons, neutrinos; strong, electromagnetic,
weak, Higgs) but the rest of the app still says topic / concept / detail / page, creates pages
through a browser pop-up, and can only link pages from selected words as "mentions". The user
wants to build their knowledge in the same language, **both on the map and while writing inside a
particle**, and wants features that make the physics idea useful for studying.

## Goals

1. **Physics names everywhere the user looks.** Field, Hadron, Quark, Lepton, Neutrino. The
   generic word is **particle** ("Open quark", "Find a particle"). No "topic", "concept",
   "detail" or "page" in the UI. The database keeps its level names (`field/topic/concept/detail`);
   only displayed words change.
2. **Fields are folders, not notes.** A field holds particles and an optional short description;
   nothing else can be typed in it. Existing field notes (and files attached to them) are deleted —
   the user agreed — after listing exactly what will go and confirming. In the sidebar a field
   always shows its open/close toggle, even when empty.
3. **Create particles** in one small box (name + kind, kind pre-picked from context, changeable
   among what is allowed there), used by:
   - **map double-click**: empty space → Field; inside a field region but outside hadrons →
     Hadron (or Lepton); inside a hadron → Quark. Double-click on a particle still opens it; a
     selected quark or lepton's card has "+ Neutrino" (approved by the user in round 2). The new
     particle stays where it was clicked (pinned).
   - sidebar "+" buttons, the field screen's buttons, and the home page;
   - **⌘K → "New…"** from anywhere (name, kind, search for where it belongs).
4. **Create interactions by hand.** The interaction kind (strong / EM / weak / Higgs) is always
   derived from what is joined — never chosen. **Interactions have no meanings** (revised in round 2
   by the user: no mentions / prerequisite of / uses / … anywhere in the UI). In the database, text
   links keep the `mentions` type and hand-made ones use `related`; neither name is shown.
   - **map**: Shift-drag (or an "Interact" mode button, for touch) from one particle to another;
     the line previews its kind while dragging; on release the interaction is made (my call:
     plain drag keeps moving particles, as today).
   - **inside a particle**: "↗ Link" on selected words works as today; an **Interactions** section
     lists every interaction of the particle (both directions, kind, where it came from) with
     **+ Add** (pick a particle) and remove for ones not tied to words. It replaces today's
     Backlinks list.
5. **Field features:** overview counts (hadrons, quarks, leptons, neutrinos) and the fields it is
   most connected to (its Higgs links); **choose its colour**; **hide from map**; **reorder** its
   hadrons and leptons (drag in the sidebar; the field screen follows the same order).
6. **Particle features:**
   - **Symbol**: a short maths symbol (≤ 16 characters, rendered with KaTeX) shown after the name
     on the map and in headings.
   - **Moves, in physics terms** (approved): **Deconfine** (quark leaves its hadron → lepton),
     **Confine into…** (lepton joins a hadron → quark), **Hadronize** (a quark becomes its own
     hadron; its neutrinos become its quarks… see rules), **Tunnel to…** (move to another field).
   - **Quick neutrinos**: a neutrino can be added as a one-line entry inside its parent particle's
     screen without opening a page; it can be opened as a full page later.
   - **Half-life** (approved numbers): brightness on the map = freshness
     `max(40%, 100% − 10% × months since last excited)` (linear; floor 40% after six months).
     Under 60% a particle is **decaying** and appears in a **Decaying** list. Opening a particle
     that is not decaying re-excites it (my call). A decaying particle needs **two Excites at
     least 7 days apart** ("1 of 2" after the first); the second restores 100%. Size/halo on the
     map keeps meaning "how much it holds".
7. **Home page**: replaces "Your knowledge + Add field" with: a **New field** form with more
   options (name, description, colour), the user's fields as cards (colour, description, counts,
   hidden state), the **Decaying** list, and the **sample set** controls.
8. **Sample set**: a showcase universe from the mockup (Quantum Mechanics, Linear Algebra,
   Classical Mechanics, Group Theory, with hadrons, quarks, leptons, neutrinos, symbols, short
   notes, interactions with meanings, a few particles back-dated so they decay) — marked as
   samples; "Load samples" / "Remove samples" on the home page.

## Non-goals

- Restyling the writing editor, Review page and the glyph-sheet board (later design work).
- Gaps (Phase 4), putting the app online.
- Changing the database's level names.

## Anti-goals

- Losing user text silently: field-note deletion lists what goes and asks first; link origin is
  tracked so saving a page never deletes a hand-made interaction.
- A particle disappearing from the map through decay (floor 40%).
- Letting the user pick an interaction kind that contradicts the structure (two quarks in one
  hadron are always strong).

## Approaches considered

**Where hand-made links live.**
(a) A new `origin` column on `links` (`text` | `manual` | `ai`); page-save sync only touches
`text` links (of any meaning). (b) A separate table for manual links. (c) Store map links as
invisible marks in the source particle's text. → **(a), my call**: one table keeps the map,
Interactions list and Review simple; (b) duplicates every query; (c) breaks for fields (no text)
and is fragile.

**Half-life storage.** (a) `excited_at` and `excite_pending_at` on nodes; freshness computed on
read. (b) A stored brightness updated by a scheduled job. → **(a), my call**: no background job
(free tier), always exact.

**Order of work** (three rounds, each shippable and tested on its own):
1. **Foundations and names** — migration (new columns, `origin` backfill), physics vocabulary,
   field screen as a folder (+ confirmed deletion of field notes), sidebar folders with particle
   glyphs and a ⋯ menu, the creation box + ⌘K, the new home page, the sample set.
2. **Interactions** — origin-aware sync, meaning on "↗ Link", Interactions section, map
   Shift-drag and map double-click creation.
3. **Particle and field features** — symbol, Deconfine / Confine / Hadronize / Tunnel, colour,
   hide, reorder, overview counts, half-life + Excite + Decaying list, quick neutrinos.

## Data changes (decided)

- `nodes`: `description text`, `symbol text` (≤ 16), `colour text` (fields; `#rrggbb` or null =
  palette), `hidden boolean default false` (fields), `sort_order integer`,
  `excited_at timestamptz default now()`, `excite_pending_at timestamptz`,
  `is_sample boolean default false`.
- `links`: `origin text not null check in ('text','manual','ai')`; backfill approved links with
  text evidence → `text`, suggested/AI rows → `ai`, the rest → `manual`.
- The database already allows the moves: quark ↔ lepton is a change of parent (topic ↔ field) at
  the same level; Hadronize changes a concept to a topic under the same field (its details must
  first become its concepts — **my call: Hadronize turns the quark's neutrinos into the new
  hadron's quarks**); Tunnel re-parents under another field (a quark tunnels as a lepton; a
  hadron takes its quarks and neutrinos with it).

## Left to the builder

Exact component split, the ⌘K palette's look, drag-to-reorder mechanics, how the field screen's
small map is drawn (reuse the map renderer scoped to one field), copy wording within the
vocabulary above, sample content text.
