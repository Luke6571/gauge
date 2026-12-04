# Gauge — Phase 2 Design: Notion-style pages, inline links, the map

Extends `2026-12-04-web-of-knowledge-design.md`. Decisions below were made with the user on 2026-12-04 after using Phase 1.

## Why this changes
Using Phase 1, the user wants each node to feel like **one Notion page**: no "Notes"/"Files" sections, uploads shown inline where they were dropped. Connections must come **from the text itself**: a mention of "quantum tunneling" in *Stellar nuclear fusion* is a highlighted phrase that leads to the *Quantum Tunneling* page, not a tag.

## Decisions (user)
- **One continuous page per node**: title + one document. Images, PDFs and other files live inline where dropped or inserted. No separate sections.
- **Inline links**: a phrase in the text is highlighted (distinct link colour) and opens the target page. These in-text links *are* the web the map draws.
- **AI suggestions (Phase 3)**: shown as a **faint dotted inline highlight** on the phrase; clicking it shows target (+ section) and evidence with **Accept / Reject**. Accepted → solid highlight.

## Proposals (mine; the user may correct)
- Links can target a **section** (a heading block) of the target page; clicking scrolls there (`/node/<id>#<blockId>`).
- Manual linking (user decision, replaces the earlier `[[` idea): **select words → "↗ Page" in the formatting toolbar → search box prefilled with the selection → pick a page or section**; the selected words become the link.
- Child topics are shown in a **Notion-style left sidebar tree** (expand/collapse, "+" to add a child), not on the page.

## Approaches considered (links)
- **A. Links stored in the document; the links table is derived on save**: **chosen.** The document is the single source of truth; deleting the phrase deletes the edge; the map can never drift from the text.
- B. Links only in the `links` table, with text offsets: offsets break as you edit; rejected.
- C. AI writes suggested links straight into the document: it would edit a page while you type, and unapproved links would pollute content; rejected. Suggestions instead live in `links` with `status='suggested'` and are drawn as editor decorations (Phase 3).

## Design
**Page model**
- `notes.node_id` becomes unique (one document per node). A migration merges existing multi-note nodes by concatenating their content in creation order.
- The page = sidebar tree (left) + title + editor. The "+ New note", Notes and Files sections are removed.
- Editor blocks: default text blocks, `equation`, `image` (existing), **`pdf`** (new custom block: `{fileId, name}` → inline `PdfViewer` with "open full screen"), generic **`file`** (download chip). Dropping or pasting a PDF creates a `pdf` block, an image creates an `image` block, anything else a `file` block. All go through the existing presign → PUT → complete flow with `noteId`.
- The stale-attachment purge (Phase 1) now also matches `pdf`/`file` blocks by `fileId`.

**Inline links**
- New BlockNote inline content `nodeLink`: props `{ targetId, targetBlockId?, label }`, with the visible text = the phrase. It renders as a highlighted span and navigates on click; a broken target (deleted node) renders struck-through grey.
- Selecting text and clicking "↗ Page" opens a search over node titles and `heading` blocks (SQL: `search_headings`), and wraps the selection in `nodeLink`.
- On save (`saveNote`): `extractLinks(content)` → `{targetId, targetBlockId, text, blockId}[]`; replace this page's `links` rows of type `mentions` with status `approved` (insert new, delete removed; **never touch `suggested` rows**). New link type `mentions` (directed).
- Backlinks: each page shows a small "Linked from" list under the title (derived from `links`). This is not a section; it's a collapsed one-line affordance.

**Map (2b)**
- `/map`: Sigma.js + graphology, WebGL. Nodes = all nodes; edges = approved links + parent→child (faint).
- **Semantic zoom**: camera ratio thresholds show fields → topics → concepts → details. Hidden nodes collapse into their nearest visible ancestor, and edges between hidden nodes aggregate onto visible ancestors (thickness = count).
- Layout: ForceAtlas2 seeded with children around parents. Positions are persisted (`nodes.x/y`); dragging pins a node.
- Interactions: click → open the page (side panel or navigate), hover → neighbours highlighted, search box (title), subject filter (by field), link-type toggles, "expand neighbours".
- Moving a node to a new parent re-validates the subtree's levels (fixes deferred minor #12) before Phase 2b ships drag-to-reparent. (Drag-to-reparent itself is not in 2b.)

## Non-goals (Phase 2)
AI suggestions and the review UI (Phase 3; the data model is ready), gap detection, the visual design pass, typing `$…$` auto-math, mobile layout.

## Plans
- **2a**: page model + inline files + `nodeLink` + `[[` + derived links + backlinks + sidebar tree.
- **2b**: map.
