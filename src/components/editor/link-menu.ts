import type { LinkTarget } from "@/lib/notes";

/** Suggestion-menu items for `[[`: pages first, then sections ("Page › Heading"). */
export function linkMenuItems(targets: LinkTarget[], insert: (t: LinkTarget) => void) {
  return targets.map((t) => ({
    title: t.heading ? `${t.nodeTitle} › ${t.heading}` : t.nodeTitle,
    subtext: t.heading ? "Section" : t.level,
    group: "Link to page",
    onItemClick: () => insert(t),
  }));
}
