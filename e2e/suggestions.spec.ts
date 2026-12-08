import { expect, test, type APIRequestContext } from "@playwright/test";
import { admin, cleanup, makeNode, signIn, waitSaved } from "./helpers";

const stamp = Date.now();
const para = (id: string, text: string) => ({ id, type: "paragraph", props: {}, content: [{ type: "text", text, styles: {} }], children: [] });

/** Call one of the connector's tools the way Claude does. */
async function callTool(request: APIRequestContext, name: string, args: unknown, token = process.env.GAUGE_MCP_TOKEN!) {
  return request.post("/api/mcp", {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json, text/event-stream", "Content-Type": "application/json" },
    data: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } },
  });
}
const toolText = async (res: Awaited<ReturnType<typeof callTool>>) =>
  ((await res.json()) as { result: { content: { text: string }[] } }).result.content.map((c) => c.text).join("\n");

test.afterAll(async () => {
  await admin().from("suggestions").delete().like("payload->>title", `%${stamp}%`);
});

test("the connector refuses a wrong token", async ({ request }) => {
  const res = await callTool(request, "list_pages", {}, "wrong-token");
  expect(res.status()).toBe(401);
});

test("a link Claude suggests shows dotted in the page; Accept turns it into a link", async ({ page, request }) => {
  await signIn(page);
  try {
    const field = await makeNode(`E2E Physics ${stamp}`, "field");
    const topic = await makeNode(`E2E QM ${stamp}`, "topic", field);
    const qt = await makeNode(`Quantum Tunneling ${stamp}`, "concept", topic);
    const sf = await makeNode(`Stellar fusion ${stamp}`, "concept", topic, [
      para("p1", "Protons get through the Coulomb barrier by quantum tunneling in the core."),
    ]);

    const res = await callTool(request, "suggest_links", {
      page_id: sf,
      links: [{ phrase: "quantum tunneling", block_id: "p1", target_page_id: qt, reason: "The core fusion rate depends on it" }],
    });
    expect(res.ok()).toBe(true);
    expect(await toolText(res)).toContain("added");

    await page.goto(`/node/${sf}`);
    const dotted = page.locator(".gauge-suggestion", { hasText: "quantum tunneling" });
    await expect(dotted).toBeVisible();
    await expect(page.getByRole("link", { name: "Review", exact: true })).toBeVisible();

    await dotted.click();
    const pop = page.getByRole("dialog", { name: "Suggested link" });
    await expect(pop).toContainText(`Link to Quantum Tunneling ${stamp}`);
    await expect(pop).toContainText("The core fusion rate depends on it");
    await pop.getByRole("button", { name: "✓ Accept" }).click();

    await expect(page.locator(".gauge-suggestion")).toHaveCount(0, { timeout: 20_000 });
    await expect(page.locator(".bn-editor a", { hasText: "quantum tunneling" })).toBeVisible();
    await waitSaved(page);

    const { data } = await admin().from("links").select("status").eq("source_id", sf).eq("target_id", qt);
    expect(data).toEqual([{ status: "approved" }]);
  } finally {
    await cleanup(page, stamp);
  }
});

test("Review page: reject a link, accept a link and a new page", async ({ page, request }) => {
  const s2 = stamp + 1;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Chem ${s2}`, "field");
    const topic = await makeNode(`E2E Stat mech ${s2}`, "topic", field);
    const pf = await makeNode(`Partition function ${s2}`, "concept", topic);
    const ent = await makeNode(`Entropy ${s2}`, "concept", topic);
    const sm = await makeNode(`Stat mech notes ${s2}`, "concept", topic, [
      para("p1", "The partition function gives the entropy directly."),
    ]);
    await callTool(request, "suggest_links", {
      page_id: sm,
      links: [
        { phrase: "partition function", block_id: "p1", target_page_id: pf, reason: "Defined there" },
        { phrase: "entropy", block_id: "p1", target_page_id: ent, reason: "Defined there too" },
      ],
    });
    const pr = await callTool(request, "suggest_pages", {
      pages: [{ title: `Boltzmann distribution ${s2}`, parent_page_id: field, reason: "Used but has no page" }],
    });
    expect(await toolText(pr)).toContain("added");

    await page.goto("/review");
    const waiting = page.getByRole("list", { name: "Waiting" });
    const answer = async (name: string, target: string, reply: "Accept" | "Reject") => {
      await waiting.getByRole("button", { name }).click();
      const shown = page.getByTestId("review-item");
      await expect(shown.getByRole("heading")).toHaveText(target);
      await shown.getByRole("button", { name: reply, exact: true }).click();
      await expect(waiting.getByRole("button", { name })).toHaveCount(0, { timeout: 20_000 });
    };
    await page.waitForLoadState("networkidle");
    await answer(`Stat mech notes ${s2} to Entropy ${s2}`, `Entropy ${s2}`, "Reject");
    await answer(`Stat mech notes ${s2} to Partition function ${s2}`, `Partition function ${s2}`, "Accept");
    await answer(`New hadron: Boltzmann distribution ${s2}`, `Boltzmann distribution ${s2}`, "Accept");

    const sb = admin();
    const { data: links } = await sb.from("links").select("target_id, status").eq("source_id", sm);
    expect(links).toEqual(
      expect.arrayContaining([
        { target_id: pf, status: "approved" },
        { target_id: ent, status: "rejected" },
      ]),
    );
    const { data: made } = await sb.from("nodes").select("level, parent_id").eq("title", `Boltzmann distribution ${s2}`);
    expect(made).toEqual([{ level: "topic", parent_id: field }]);
    const { data: note } = await sb.from("notes").select("content").eq("node_id", sm).single();
    expect(JSON.stringify(note!.content)).toContain(pf);
  } finally {
    await cleanup(page, s2);
  }
});

test("an open page that was changed elsewhere refuses to overwrite it and offers a reload", async ({ page }) => {
  const s3 = stamp + 2;
  await signIn(page);
  try {
    const field = await makeNode(`E2E Bio ${s3}`, "field");
    const topic = await makeNode(`E2E Cells ${s3}`, "topic", field);
    const n = await makeNode(`Mitosis ${s3}`, "concept", topic, [para("p1", "Cells divide.")]);
    await page.goto(`/node/${n}`);
    await expect(page.getByText("Cells divide.")).toBeVisible();
    // Somewhere else (e.g. Accept on Review) saves the page after this tab loaded it.
    await admin().from("notes").update({ plain_text: "changed elsewhere", updated_at: new Date().toISOString() }).eq("node_id", n);
    await page.getByText("Cells divide.").click();
    await page.keyboard.press("End");
    await page.keyboard.type(" Twice.");
    await expect(page.getByText(/changed somewhere else/)).toBeVisible({ timeout: 15_000 });
    const { data } = await admin().from("notes").select("plain_text").eq("node_id", n).single();
    expect(data!.plain_text).toBe("changed elsewhere");
  } finally {
    await cleanup(page, s3);
  }
});
