/* eslint-disable @typescript-eslint/no-explicit-any */
type Block = { id?: string; content?: any; children?: Block[]; [k: string]: any };
export type LinkProps = { targetId: string; targetBlockId: string; label: string };

/** Split one text item around the phrase and put a link in the middle; null if it isn't in this item. */
function splitItem(item: any, phrase: string, link: LinkProps): any[] | null {
  if (item?.type !== "text" || typeof item.text !== "string") return null;
  const at = item.text.toLowerCase().indexOf(phrase.toLowerCase());
  if (at < 0) return null;
  const styles = item.styles ?? {};
  const before = item.text.slice(0, at);
  const middle = item.text.slice(at, at + phrase.length);
  const after = item.text.slice(at + phrase.length);
  return [
    ...(before ? [{ type: "text", text: before, styles }] : []),
    { type: "nodeLink", props: { ...link }, content: [{ type: "text", text: middle, styles }] },
    ...(after ? [{ type: "text", text: after, styles }] : []),
  ];
}

function wrapInBlock(b: Block, phrase: string, link: LinkProps): Block | null {
  if (!Array.isArray(b.content)) return null;
  for (let i = 0; i < b.content.length; i++) {
    const parts = splitItem(b.content[i], phrase, link);
    if (parts) return { ...b, content: [...b.content.slice(0, i), ...parts, ...b.content.slice(i + 1)] };
  }
  return null;
}

/** Replace the first block (depth-first) for which `fn` returns a new block. */
function replaceFirst(blocks: Block[], fn: (b: Block) => Block | null): Block[] | null {
  for (let i = 0; i < blocks.length; i++) {
    const own = fn(blocks[i]);
    if (own) return [...blocks.slice(0, i), own, ...blocks.slice(i + 1)];
    const kids = blocks[i].children?.length ? replaceFirst(blocks[i].children!, fn) : null;
    if (kids) return [...blocks.slice(0, i), { ...blocks[i], children: kids }, ...blocks.slice(i + 1)];
  }
  return null;
}

/**
 * Make the first occurrence of `phrase` (in block `blockId`, else anywhere) a link.
 * Text that is already a link is left alone. Returns null when the phrase isn't there any more.
 */
export function wrapPhrase(content: Block[], blockId: string | null, phrase: string, link: LinkProps): any[] | null {
  if (!phrase.trim()) return null;
  if (blockId) {
    const inBlock = replaceFirst(content, (b) => (b.id === blockId ? wrapInBlock(b, phrase, link) : null));
    if (inBlock) return inBlock;
  }
  return replaceFirst(content, (b) => wrapInBlock(b, phrase, link));
}

/** Is the phrase still somewhere in the page's plain (unlinked) text? */
export function findPhrase(content: Block[], phrase: string): boolean {
  return wrapPhrase(content, null, phrase, { targetId: "", targetBlockId: "", label: "" }) !== null;
}

const textOf = (content: any): string =>
  Array.isArray(content) ? content.map((i) => (typeof i?.text === "string" ? i.text : textOf(i?.content))).join("") : "";

/** What is written either side of the phrase in its sentence (in block `blockId`, else wherever it comes first); nothing when it has gone. */
export function sentenceAround(content: Block[], blockId: string | null, phrase: string): { before: string; phrase: string; after: string } {
  const all: Block[] = [];
  const walk = (bs: Block[]) => bs.forEach((b) => (all.push(b), walk(b.children ?? [])));
  walk(content ?? []);
  const want = phrase.toLowerCase();
  const has = (b?: Block) => !!b && textOf(b.content).toLowerCase().includes(want);
  const named = all.find((b) => b.id === blockId);
  const block = has(named) ? named : all.find(has);
  if (!block || !want.trim()) return { before: "", phrase, after: "" };
  const text = textOf(block.content);
  const at = text.toLowerCase().indexOf(want);
  const end = at + phrase.length;
  const start = Math.max(0, ...[". ", "! ", "? ", "\n"].map((s) => text.lastIndexOf(s, at - 1)).map((i) => (i < 0 || at === 0 ? 0 : i + 1)));
  const stop = text.slice(end).search(/[.!?](\s|$)|\n/);
  const close = stop < 0 ? text.length : end + stop + 1;
  let before = text.slice(start, at).trimStart();
  let after = text.slice(end, close).trimEnd();
  if (before.length > 140) before = `…${before.slice(-140).replace(/^\S*\s/, "")}`;
  if (after.length > 140) after = `${after.slice(0, 140).replace(/\s\S*$/, "")}…`;
  return { before, phrase: text.slice(at, end), after };
}
