# Gauge — Design (formerly "Web of Knowledge")

## Context
A personal, cloud-only study-notes app where notes are connected into a zoomable "map of what I know".
Writing about stellar cores that mentions quantum tunneling should "web" to the Quantum Tunneling notes.
The user doesn't want to build the web by hand: AI proposes concepts and links, the user approves them.
The map should also show *gaps*: prerequisites the user hasn't covered yet.
Nothing is stored on the Mac; everything lives on free cloud tiers except AI usage (pay-per-use, cents per document).
UI/design is a heavy priority later; **this phase is about functionality**, built so a design pass can come next.

## Decisions made with the user
- **Note sources:** both: a one-time import of existing files (PDFs, slides, scans) *and* ongoing typed notes.
- **"Known" = has notes.** A concept counts as covered if it has notes. A gap is an AI-inferred prerequisite with no matching concept. No confidence ratings in v1.
- **Hierarchy = one home + cross-links.** Each concept has exactly one parent ("home"), which decides where it sits when zooming. Cross-field connections are typed links.
- **Approach A:** Supabase Postgres (notes, graph, vector search, auth) + files split across Cloudflare R2 and Backblaze B2 (~20 GB free) + Next.js web app + Claude API.
- **AI access = both, locked to the user only:**
  - *Automatic (API):* prepaid Console credit (~$5 to start, no auto-reload, Console spend limit + in-app daily cap). `claude-haiku-5-5` handles live link suggestions while typing ($0.10/$0.50 per M tokens ≈ cents/month). The API key lives only in server secrets, never in the browser. Every AI route checks for the single allowed user id; sign-ups are disabled.
  - *On-demand (subscription):* a private MCP server exposed by the app (bearer token only the user holds) with tools like `list_unprocessed`, `get_note`, `propose_concepts`, `propose_links`, `find_gaps`. The user adds it to claude.ai / Claude Code and asks Claude to run the heavy jobs (backlog import, full gap analysis) on their existing plan. All writes go to the review queue, never straight onto the map.
  - Optional fallback: bulk import via the API with `claude-sonnet-5-5` + the Batch API (50% off), estimated at ~$12 per 300 PDFs.

## Goals
1. Notion-like editor: Markdown shortcuts, LaTeX (inline/block), code blocks, images; plus attached PDFs/slides viewable in-app.
2. A zoomable map with semantic zoom levels: **Field → Topic → Concept → Detail → the note itself**.
3. AI extraction: on import or save, propose concepts (with a suggested home in the hierarchy) and typed links → a **review queue** to approve, edit or reject.
4. Graph interaction: zoom, drag (pins position), click a node to open it, explore neighbours / expand connections, filter by subject (field), show only certain link types, search.
5. Gap detection: "ghost" nodes for missing prerequisites, attached where they would belong.
6. Mini webs: derivations and side notes are Detail-level nodes under a concept, so zooming into a concept reveals its own small web.
7. Extensible link types (data, not code).

## Non-goals (v1)
- Multi-user, sharing, collaboration. (Single user, but behind login.)
- Converting PPTX/Keynote files: upload slides as PDF.
- Confidence/mastery tracking, spaced repetition.
- Offline mode / local copies.
- Final visual design (functional, clean UI only; design pass later).

## Anti-goals (fail even if it "works")
- AI writes to the graph without approval: nothing enters the map unapproved.
- Map becomes an unreadable hairball: zoom levels must actually hide detail.
- Layout reshuffles on every visit: positions are persisted and stable.
- Files stored on the Mac / surprise bills: storage is capped and visible; AI spend is visible.

## Constraints (free tiers; verify current numbers before building)
- Supabase free: ~500 MB Postgres, 1 GB storage, project pauses after ~1 week idle (resume from the dashboard).
- Cloudflare R2 free: 10 GB, no egress fees. Backblaze B2 free: 10 GB; serve through Cloudflare so downloads are free.
- Hosting: Vercel or Cloudflare Pages free tier.
- Claude API: paid per use; batch and cache to keep it to a few $/month.
- App name lives in one config constant to make renaming trivial.

## Approaches considered
- **A. Postgres (Supabase) + R2/B2 + Next.js + Claude**: **chosen.** One database for everything; pgvector handles similarity; graph scale (≤100k links) is trivial for Postgres.
- B. Neo4j AuraDB + Postgres: nicer graph queries, but two stores to keep in sync, and the free tier pauses/caps. Rejected.
- C. Markdown files in cloud storage: portable, but the AI and review features need A's index anyway. Rejected. (Mitigation: provide Markdown export later.)

## Architecture
**Stack:** Next.js (App Router, TypeScript) · Supabase (Postgres + pgvector + Auth + Edge Functions) · R2 + B2 via S3 SDK · Sigma.js + graphology (WebGL graph) · BlockNote/TipTap editor + KaTeX · pdf.js viewer · Claude API via `@anthropic-ai/sdk` (`claude-haiku-5-5` for live suggestions, `claude-sonnet-5-5` for optional API bulk extraction) · MCP server (TypeScript SDK) for the subscription path.

**Data model (core tables)**
- `nodes`: id, title, level (`field|topic|concept|detail`), parent_id (single home), summary, embedding (vector), is_ghost, x, y, pinned, created_by (`user|ai`).
- `notes`: id, node_id, content (editor JSON), plain_text, updated_at. A node can have several notes.
- `files`: id, note_id/node_id, bucket (`r2|b2|supabase`), key, size, mime, extracted_text.
- `link_types`: id, name (e.g. `uses`, `prerequisite_of`, `derived_from`, `example_of`, `related`), directed, colour. Add types by inserting rows.
- `links`: id, source_id, target_id, type_id, status (`suggested|approved|rejected`), confidence, rationale, evidence (quoted snippet + note_id).
- `suggestions`: queue entries for proposed new nodes / re-parenting / links, with status and source job.
- `jobs`: ingest/extraction jobs with status, cost (tokens), errors.

**Storage router:** one module `storage.put/get/delete`. Small images go to Supabase storage. Large files go to R2 until ~9.5 GB is used, then to B2. Usage is computed from `files.size`. Optional PDF compression on upload.

**AI pipeline**
1. *Ingest:* extract text (PDF text layer; scans/handwriting/formula images → Claude vision) → chunk.
2. *Embed* chunks and node summaries (Supabase built-in `gte-small` in an Edge Function, free; the builder may swap in Voyage).
3. *Extract:* Claude receives the chunk + a candidate list of existing nodes (nearest by embedding) and returns JSON: concepts (match existing or new + proposed parent), links (source, target, type, rationale, quote).
4. *Queue:* everything lands in `suggestions`; the review UI shows a diff ("new concept *Gamow peak* under *Stellar Nucleosynthesis*; link → *Quantum Tunneling* [uses]").
5. *Typed notes:* debounced on save, only changed blocks are re-processed.
6. *Bulk import:* runs as background jobs with progress and cost shown; the review queue is grouped per document.

**Gap detection:** for each approved concept, Claude lists its standard prerequisites (cached per concept). Each is matched to existing nodes by embedding plus a name check. Unmatched ones become ghost nodes (`is_ghost`) under a best-guess parent, drawn faint on the map, and a "Gaps" panel lists them by how many concepts depend on them.

**Map / semantic zoom**
- Camera ratio thresholds decide which levels render. Fully zoomed out: fields only (sized by number of concepts). Zooming in reveals topics, then concepts, then details.
- Links between hidden nodes are aggregated onto their visible ancestors (thicker line = more links).
- Layout: ForceAtlas2 seeded so children cluster around their home. Positions are saved; dragging pins a node.
- At the deepest zoom, clicking a concept opens its note panel (editor/PDF) beside the map.
- Controls: search (title + full text + vector), subject filter (by field), link-type toggles, "expand neighbours" on a node, focus mode (node + n hops).

## Build phases
1. Skeleton: Next.js app, Supabase auth (single user), schema + migrations, storage router (R2/B2), editor with LaTeX/code/images, PDF upload + viewer.
2. Map: Sigma graph, hierarchy, semantic zoom, drag/pin, click-to-open, search, filters, expand neighbours.
3. AI: ingest + embeddings + extraction + review queue; typed-note incremental processing (Haiku via API, with caps); private MCP server for subscription-driven bulk import and gap analysis.
4. Gap detection + ghost nodes + Gaps panel.
5. (Later) Design pass, Markdown export, more link types.

## Left to the builder
Exact zoom thresholds; editor library choice (BlockNote vs TipTap); chunk sizes and prompts; embedding provider; Vercel vs Cloudflare Pages.

## Verification
- Unit tests: storage router (bucket choice at thresholds), link aggregation across zoom levels, extraction JSON validation, gap matching.
- End-to-end (Playwright): sign in → write a note on "Stellar cores" mentioning tunneling → a suggestion appears → approve → a link renders on the map → zoom out shows it aggregated between Astrophysics and Quantum Mechanics.
- Import a real lecture PDF → job completes → review queue populated → approved concepts appear; the file is in R2 (or B2 once past the threshold).
- Gap check: notes on "Partition function" without "Boltzmann distribution" → a ghost node appears.
- Security: a request to an AI route from a second account or with no session → 401; the API key is absent from the client bundle; the MCP server rejects a missing or wrong token; the daily cap stops calls once reached.
- MCP: connect from Claude Code, ask it to process an unprocessed note → suggestions appear in the review queue.
- Check the Supabase/R2/B2 dashboards: nothing stored locally, usage matches the in-app storage meter.
