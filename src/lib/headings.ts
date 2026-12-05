export type Heading = { id: string; text: string; level: 1 | 2 | 3 };

type Block = { id?: string; type?: string; props?: { level?: number }; content?: unknown; children?: Block[] };
type Inline = { type?: string; text?: string; content?: unknown };

function textOf(items: unknown): string {
  return Array.isArray(items) ? (items as Inline[]).map((i) => (i.type === "text" ? (i.text ?? "") : textOf(i.content))).join("") : "";
}

/** The note's headings in order, for the contents strip. Headings inside a tab that isn't open are left out. */
export function headingsOf(content: unknown[], openTab: (tabsId: string) => number): Heading[] {
  const out: Heading[] = [];
  const walk = (blocks: Block[]) => {
    for (const b of blocks) {
      if (b.type === "heading") {
        const text = textOf(b.content).trim();
        if (text) out.push({ id: String(b.id), text, level: Math.min(3, Math.max(1, b.props?.level ?? 1)) as 1 | 2 | 3 });
      }
      if (b.type === "tabs") {
        const tabs = (b.children ?? []).filter((c) => c.type === "tab");
        const open = tabs[Math.min(openTab(String(b.id)), tabs.length - 1)];
        if (open) walk(open.children ?? []);
        continue;
      }
      if (b.children?.length) walk(b.children);
    }
  };
  walk(content as Block[]);
  return out;
}
