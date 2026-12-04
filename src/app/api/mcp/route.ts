import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { z } from "zod";
import { APP_NAME } from "@/config/app";
import { markProcessed, suggestLinks, suggestPages } from "@/lib/ai/suggest";
import { checkBearer } from "@/lib/ai/token";
import { getPageTool, listPagesTool, readFileTool } from "@/lib/ai/tools";
import { serverEnv } from "@/lib/env";
import { searchLinkTargets } from "@/lib/notes";
import { createAdminSupabase } from "@/lib/supabase/admin";

const INSTRUCTIONS = `${APP_NAME} is the user's personal study-notes app. Pages form a tree: field › topic › concept › detail.
You help by SUGGESTING; the user approves everything, nothing you do changes their notes or map directly.
Typical job ("go through my new notes"):
1. list_pages with needs_review_only=true.
2. For each page: get_page, then look for words in its text that name another page or a section of one (use search_pages / list_pages to find targets).
3. suggest_links with the exact phrase as it appears in the page (it must be in the text), the block_id it is in, and a one-line reason.
   Suggest only links a student would find useful (a concept this page uses or builds on), not every shared word. Skip phrases already linked.
4. If an important concept is discussed but has no page, suggest_pages under the most fitting parent.
5. mark_processed for the pages you went through. Then tell the user how many suggestions are waiting in Review.
For attached PDFs, read_file gives their text page by page.`;

const text = (t: string) => ({ content: [{ type: "text" as const, text: t }] });
const safe =
  <A,>(fn: (args: A) => Promise<string>) =>
  async (args: A) => {
    try {
      return text(await fn(args));
    } catch (e) {
      return { ...text(e instanceof Error ? e.message : String(e)), isError: true };
    }
  };

function buildServer() {
  const sb = createAdminSupabase();
  const owner = serverEnv().ALLOWED_USER_ID;
  const server = new McpServer({ name: APP_NAME.toLowerCase(), version: "1.0.0" }, { instructions: INSTRUCTIONS });

  server.registerTool(
    "list_pages",
    {
      description: "List the user's pages as `id | level | path`, marking pages edited since you last went through them.",
      inputSchema: { needs_review_only: z.boolean().optional().describe("Only pages with new edits") },
    },
    safe((a: { needs_review_only?: boolean }) => listPagesTool(sb, a)),
  );
  server.registerTool(
    "get_page",
    { description: "Read one page: its path, child pages, text by block_id, attached files and existing links.", inputSchema: { page_id: z.string() } },
    safe((a: { page_id: string }) => getPageTool(sb, a)),
  );
  server.registerTool(
    "search_pages",
    { description: "Find pages, and sections (headings) inside pages, whose title matches.", inputSchema: { query: z.string().min(1) } },
    safe(async (a: { query: string }) => {
      const hits = await searchLinkTargets(sb, a.query, undefined, 20);
      return hits.length
        ? hits.map((h) => `${h.nodeId} | ${h.level} | ${h.nodeTitle}${h.heading ? ` › ${h.heading} | target_block_id ${h.blockId}` : ""}`).join("\n")
        : "No matches.";
    }),
  );
  server.registerTool(
    "read_file",
    {
      description: "Read the text of an attached PDF, up to 30 pages at a time.",
      inputSchema: { file_id: z.string(), from_page: z.number().int().min(1).optional(), to_page: z.number().int().min(1).optional() },
    },
    safe((a: { file_id: string; from_page?: number; to_page?: number }) => readFileTool(sb, a)),
  );
  server.registerTool(
    "suggest_links",
    {
      description:
        "Suggest that a phrase in a page should link to another page (or a section of it). The user sees it highlighted and accepts or rejects it.",
      inputSchema: {
        page_id: z.string().describe("The page whose text contains the phrase"),
        links: z
          .array(
            z.object({
              phrase: z.string().min(1).describe("Exact words from the page text"),
              block_id: z.string().optional(),
              target_page_id: z.string(),
              target_block_id: z.string().optional().describe("A heading in the target page, if linking to a section"),
              reason: z.string().describe("One short line the user will see"),
            }),
          )
          .min(1)
          .max(50),
      },
    },
    safe(async (a: { page_id: string; links: { phrase: string; block_id?: string; target_page_id: string; target_block_id?: string; reason: string }[] }) => {
      const r = await suggestLinks(
        sb,
        owner,
        a.page_id,
        a.links.map((l) => ({ phrase: l.phrase, blockId: l.block_id, targetId: l.target_page_id, targetBlockId: l.target_block_id, rationale: l.reason })),
      );
      return r.map((x) => `"${x.phrase}": ${x.result}`).join("\n");
    }),
  );
  server.registerTool(
    "suggest_pages",
    {
      description: "Suggest new pages (e.g. a concept the notes discuss that has no page yet). parent_page_id null makes a new field.",
      inputSchema: {
        pages: z.array(z.object({ title: z.string().min(1), parent_page_id: z.string().nullable(), reason: z.string() })).min(1).max(30),
      },
    },
    safe(async (a: { pages: { title: string; parent_page_id: string | null; reason: string }[] }) => {
      const r = await suggestPages(sb, owner, a.pages.map((p) => ({ title: p.title, parentId: p.parent_page_id, rationale: p.reason })));
      return r.map((x) => `"${x.title}": ${x.result}`).join("\n");
    }),
  );
  server.registerTool(
    "mark_processed",
    { description: "Record that you have gone through these pages.", inputSchema: { page_ids: z.array(z.string()).min(1).max(500) } },
    safe(async (a: { page_ids: string[] }) => {
      await markProcessed(sb, a.page_ids);
      return `Marked ${a.page_ids.length} page(s) as gone through.`;
    }),
  );
  return server;
}

async function handle(req: Request): Promise<Response> {
  const gate = checkBearer(req.headers.get("authorization"), process.env.GAUGE_MCP_TOKEN);
  if (gate === "not configured") return Response.json({ error: "Connector is switched off" }, { status: 503 });
  if (gate === "unauthorized") return Response.json({ error: "Unauthorized" }, { status: 401, headers: { "WWW-Authenticate": "Bearer" } });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await buildServer().connect(transport);
  return transport.handleRequest(req);
}

export const POST = handle;
export const GET = handle;
export const DELETE = handle;
