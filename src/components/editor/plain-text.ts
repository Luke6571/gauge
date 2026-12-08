import { latticeText } from "@/lib/lattice/text";

/** Loose shapes of BlockNote JSON — enough to extract searchable text for the AI and search. */
type Inline = { type: string; [k: string]: unknown };

interface BlockLike {
  type: string;
  props?: Record<string, unknown>;
  content?: unknown;
  children?: BlockLike[];
}

function inlineText(items: Inline[]): string {
  return items
    .map((i) => {
      if (i.type === "text") return String(i.text ?? "");
      if (i.type === "link") return inlineText((i.content as Inline[]) ?? []);
      if (i.type === "math") return `$${String((i.props as { tex?: string })?.tex ?? "")}$`;
      if (i.type === "nodeLink") return inlineText((i.content as Inline[]) ?? []);
      return "";
    })
    .join("");
}

function blockText(b: BlockLike): string {
  const props = b.props ?? {};
  if (b.type === "equation") return `$$${String(props.tex ?? "")}$$`;
  if (b.type === "lattice") return latticeText(String(props.data ?? ""));
  if (b.type === "image" || b.type === "file" || b.type === "pdf") return String(props.caption || props.name || "");
  return Array.isArray(b.content) ? inlineText(b.content as Inline[]) : "";
}

/** One line per block (children follow their parent), LaTeX kept as $…$ / $$…$$. */
export function toPlainText(blocks: BlockLike[]): string {
  const lines: string[] = [];
  const walk = (list: BlockLike[]) => {
    for (const b of list) {
      const t = blockText(b);
      if (t) lines.push(t);
      if (b.children?.length) walk(b.children);
    }
  };
  walk(blocks);
  return lines.join("\n");
}
