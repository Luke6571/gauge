"use client";

import { createReactInlineContentSpec } from "@blocknote/react";
import { useRouter } from "next/navigation";
import { createContext, useContext, type ReactNode, type Ref } from "react";

/** Ids of pages that still exist, so links to deleted pages can be shown as broken. */
export const ExistingPagesContext = createContext<Set<string> | null>(null);

export function linkHref(targetId: string, targetBlockId: string): string {
  return `/node/${targetId}${targetBlockId ? `#${targetBlockId}` : ""}`;
}

type ViewProps = {
  targetId: string;
  targetBlockId: string;
  missing: boolean;
  text?: string;
  children?: ReactNode;
  contentRef?: Ref<HTMLSpanElement>;
  onNavigate?: (href: string) => void;
};

/** A highlighted in-text link to another page (or a heading in it). */
export function NodeLinkView({ targetId, targetBlockId, missing, text, children, contentRef, onNavigate }: ViewProps) {
  const body = children ?? text;
  if (missing) {
    return (
      <span title="Particle was deleted" className="text-neutral-400 line-through" ref={contentRef}>
        {body}
      </span>
    );
  }
  const href = linkHref(targetId, targetBlockId);
  return (
    <a
      href={href}
      className="gauge-link"
      onClick={(e) => {
        if (!onNavigate) return;
        e.preventDefault();
        onNavigate(href);
      }}
    >
      <span ref={contentRef}>{body}</span>
    </a>
  );
}

function NodeLinkInEditor(props: { targetId: string; targetBlockId: string; contentRef: Ref<HTMLSpanElement> }) {
  const router = useRouter();
  const existing = useContext(ExistingPagesContext);
  return (
    <NodeLinkView
      targetId={props.targetId}
      targetBlockId={props.targetBlockId}
      missing={!!existing && !existing.has(props.targetId)}
      contentRef={props.contentRef}
      onNavigate={(href) => router.push(href)}
    />
  );
}

/** Inline content: the visible phrase stays editable; props point at the target page/section. */
export const NodeLink = createReactInlineContentSpec(
  {
    type: "nodeLink",
    propSchema: { targetId: { default: "" }, targetBlockId: { default: "" }, label: { default: "" } },
    content: "styled",
  },
  {
    render: ({ inlineContent, contentRef }) => (
      <NodeLinkInEditor
        targetId={inlineContent.props.targetId}
        targetBlockId={inlineContent.props.targetBlockId}
        contentRef={contentRef}
      />
    ),
  },
);
