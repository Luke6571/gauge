/**
 * Tabs inside a note are real nested blocks: a `tabs` block whose children are `tab` blocks (each with a
 * `title`), whose children are that tab's content. Indenting, pasting or deleting can bend that shape; this
 * puts it back without ever dropping content.
 */
type Block = { id?: string; type: string; props?: Record<string, unknown>; content?: unknown; children?: Block[] };

const emptyParagraph = (): Block => ({ id: newId(), type: "paragraph", props: {}, content: [], children: [] });

function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2);
}

/** A tabs block with one empty paragraph per tab. */
export function tabsBlock(titles: string[]): Block {
  return {
    id: newId(),
    type: "tabs",
    props: {},
    children: titles.map((title) => ({ id: newId(), type: "tab", props: { title }, children: [emptyParagraph()] })),
  };
}

function fix(blocks: Block[], insideTabs: boolean): { blocks: Block[]; changed: boolean } {
  let changed = false;
  const out: Block[] = [];
  for (const b of blocks) {
    const kids = b.children ?? [];
    if (b.type === "tab" && !insideTabs) {
      // A tab that slipped out of its tabs block: keep its content, drop the tab.
      const inner = fix(kids, false);
      out.push(...inner.blocks);
      changed = true;
      continue;
    }
    if (b.type === "tabs") {
      const tabs = kids.filter((k) => k.type === "tab");
      const stray = kids.filter((k) => k.type !== "tab");
      if (!tabs.length) {
        // No tabs left: what was inside stays in the note.
        out.push(...fix(stray, false).blocks);
        changed = true;
        continue;
      }
      if (stray.length) {
        const last = tabs[tabs.length - 1];
        tabs[tabs.length - 1] = { ...last, children: [...(last.children ?? []), ...stray] };
        changed = true;
      }
      const fixedTabs = tabs.map((t) => {
        const inner = fix(t.children ?? [], false);
        if (inner.changed) changed = true;
        if (!inner.blocks.length) {
          changed = true;
          return { ...t, children: [emptyParagraph()] };
        }
        return inner.changed ? { ...t, children: inner.blocks } : t;
      });
      out.push(changed ? { ...b, children: fixedTabs } : b);
      continue;
    }
    const inner = fix(kids, false);
    if (inner.changed) {
      changed = true;
      out.push({ ...b, children: inner.blocks });
    } else out.push(b);
  }
  return { blocks: out, changed };
}

export function ensureTabsShape(content: unknown[]): { content: unknown[]; changed: boolean } {
  const r = fix(content as Block[], false);
  return { content: r.changed ? r.blocks : content, changed: r.changed };
}
