# Gauge — Phase 3 (AI suggestions via private connector) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Claude (on the user's plan) proposes in-text links and new pages through a private MCP connector; the user accepts/rejects them inline or on a Review page.
**Architecture:** `/api/mcp` route → stateless `McpServer` per request, bearer-token gate, tools backed by `src/lib/ai/*` (service-role client scoped to the owner). Suggestions live in `links` (suggested) and `suggestions` (new_page). Editor decorates pending phrases; `/review` lists them.
**Tech Stack:** @modelcontextprotocol/sdk 1.32 (WebStandardStreamableHTTPServerTransport, stateless, JSON responses), zod 4, pdfjs-dist, BlockNote/ProseMirror decorations.
**Spec:** docs/superpowers/specs/2026-12-04-phase3-ai-suggestions-design.md

## Global Constraints
- Connector requires `Authorization: Bearer $GAUGE_MCP_TOKEN` (constant-time compare); missing/wrong → 401; token unset → 503.
- Connector never writes approved links or page content; only `links.status='suggested'` (type mentions) and `suggestions` (kind new_page, status pending).
- A suggestion whose (source,target,mentions) row already exists in any status is skipped and reported as such.
- `suggest_links` requires the phrase to occur in the page's text (case-insensitive); otherwise it is refused for that item.

## Review Focus
1. Wrong/missing token → 401, no data → Task 2 test.
2. Suggestion for a phrase that was later edited away → no decoration, Review shows "phrase no longer in the page" with Reject only → Task 4.
3. Rejected suggestion is never shown again, and AI cannot re-create it → Task 1 test.
4. Accept on Review while the page is open elsewhere → page reload shows the link (server edit + save) → Task 4 e2e.
5. Suggested page under a parent that was deleted → accept fails cleanly → Task 1 test.

### Task 1: Suggestion data layer
Files: `supabase/migrations/0004_ai.sql` (notes.ai_processed_at; index), `src/lib/ai/suggest.ts`, `src/lib/ai/wrap.ts`, tests.
- `suggestLinks(sb, ownerId, sourceId, items[])`, `suggestPages(sb, ownerId, items[])`, `listPending(sb)`, `rejectLink(sb,id)`, `acceptPage(sb,id)`, `rejectPage(sb,id)`, `markProcessed(sb, nodeIds)`.
- `wrapPhrase(content, blockId|null, phrase, link) → content | null` (pure; splits a text item, keeps styles; null if not found).
- `acceptLinkOnServer(sb, linkId)` → wraps phrase in the stored page and saves (sync promotes the row).
### Task 2: MCP connector
Files: `src/lib/ai/tools.ts` (pure tool handlers), `src/lib/ai/pdf-text.ts`, `src/app/api/mcp/route.ts`, tests (token gate, tool handlers with fake DB).
### Task 3: In-page suggestions
Files: `src/components/editor/suggestions.ts(x)` (ProseMirror plugin: decorations for pending phrases; popover with Accept/Reject), wire into NoteEditor; page loads pending suggestions for the node.
### Task 4: Review page + header count + e2e
Files: `src/app/review/page.tsx`, actions, layout header link; `e2e/suggestions.spec.ts` (connector call with token → suggestion visible dotted in page → Accept → link; Review page accept/reject; wrong token 401).
