import type { Node as PMNode } from "prosemirror-model";
import type { Segment } from "./suggestion-match";

/** The editor document as runs of text: position, block id, and whether the run is already a page link. */
export function segmentsFromDoc(doc: PMNode): Segment[] {
  const out: Segment[] = [];
  doc.descendants((node, pos, parent) => {
    if (!node.isText || !node.text) return;
    const $pos = doc.resolve(pos);
    let blockId = "";
    for (let d = $pos.depth; d > 0; d--) {
      const n = $pos.node(d);
      if (n.type.name === "blockContainer") {
        blockId = String(n.attrs.id ?? "");
        break;
      }
    }
    const inLink = parent?.type.name === "nodeLink";
    const prev = out[out.length - 1];
    if (prev && prev.blockId === blockId && prev.inLink === inLink && prev.pos + prev.text.length === pos) prev.text += node.text;
    else out.push({ text: node.text, pos, blockId, inLink });
  });
  return out;
}
