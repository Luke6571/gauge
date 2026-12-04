# Gauge — Phase 3: AI link suggestions without API credit (design)

## Intent
The user wants AI to propose links between notes, approved by them, **without paying for API credit yet**. Their Claude plan does the thinking through a private connector (MCP); the app stores suggestions and shows them for approval. Automatic suggestions while typing (Haiku API) are deferred, but the app is built so they can be switched on later by adding a key.

## Decisions (user)
- AI suggestions appear as a **faint dotted highlight on the phrase** in the page; click → Accept / Reject. (Phase 2 decision.)
- No API spend now; suggestions are produced when the user asks Claude (Claude Code now; claude.ai after the app is online).

## Goals
1. Private MCP server at `/api/mcp`, bearer token only the user holds (`GAUGE_MCP_TOKEN`), stateless Streamable HTTP. All writes are *suggestions* — never approved links, never page edits.
2. Tools: `list_pages` (tree, with `needs_review` = edited since last processed), `get_page` (title, path, text by block id, attached files, existing links/suggestions), `search_pages`, `read_file` (text of an attached PDF, by page range), `suggest_links` (phrase in a block → target page/section, rationale), `suggest_pages` (new page under a parent, rationale), `mark_processed`.
3. In-page: pending suggestions decorate the first matching phrase in their block (fallback: anywhere in the page) with a dotted underline; popover shows target, rationale, Accept/Reject. Accept turns the phrase into a normal highlighted link (save then promotes the row to approved). Reject marks the row rejected.
4. `/review` page: all pending suggestions grouped by page; Accept / Reject / Accept all. Accepting a link here edits the stored page (wraps the phrase); accepting a new page creates it.
5. Header shows "Review (n)" when there are pending suggestions.

## Non-goals
Automatic Haiku suggestions (later, behind an API key). Gap detection (Phase 4). OCR for scanned PDFs (read_file returns "no text layer" for those). Typed links other than `mentions` in text.

## Anti-goals
AI changing the map or text without approval. A rejected suggestion coming back. Connector reachable without the token.

## Approaches
- **A. MCP connector on the user's plan + suggestion rows in Postgres** — chosen (no spend, user's own Claude does the reading).
- B. Haiku API now — rejected: the user doesn't want to pay yet.
- C. Export notes to files and have Claude edit them — rejected: bypasses approval, loses structure.

## Builder's calls
- Suggested links reuse `links` (status `suggested`, type `mentions`, evidence `{phrase, blockId, targetBlockId}`); new pages use `suggestions` (kind `new_page`). Unique (source,target,type) means a rejected pair is never re-suggested.
- `notes.ai_processed_at` tracks what Claude has looked at.
- Writes from the connector use the service role with `owner_id = ALLOWED_USER_ID`; ids are validated to exist.
- PDF text via `pdfjs-dist` on the server.
