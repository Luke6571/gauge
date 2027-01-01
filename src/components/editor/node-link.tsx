"use client";

import { createReactInlineContentSpec } from "@blocknote/react";
import { useRouter } from "next/navigation";
import { createContext, useContext, type ReactNode, type Ref } from "react";
import type { NodeLevel } from "@/lib/types";
import { kindOfLevel, type ParticleKind } from "@/lib/particles";
import { useHoverCard, type CardInfo } from "./hover-card";

/** Targets that still exist (others show as struck through), with their level: a neutrino opens in the side peek. */
export type ExistingTargets = Record<string, { level: NodeLevel; kind?: ParticleKind; title?: string; symbol?: string | null; path?: string[] }>;
export const ExistingPagesContext = createContext<ExistingTargets | null>(null);

/** Opens a neutrino in the side peek of the screen showing this note. */
export const PeekContext = createContext<{ open(id: string, title?: string): void } | null>(null);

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
  /** Set when the target is a neutrino: the words are a highlight that opens its peek. */
  onPeek?: () => void;
  /** What the hover card shows: where the particle lives. */
  card?: CardInfo;
};

/** A highlighted in-text link to another page (or a heading in it). */
export function NodeLinkView({ targetId, targetBlockId, missing, text, children, contentRef, onNavigate, onPeek, card }: ViewProps) {
  const body = children ?? text;
  const hover = useHoverCard(missing ? undefined : card);
  const hoverProps = { onMouseEnter: (e: { currentTarget: HTMLElement }) => hover.enter(e.currentTarget), onMouseLeave: hover.leave };
  if (missing) {
    return (
      <span title="Particle was deleted" className="text-[var(--muted)] line-through" ref={contentRef}>
        {body}
      </span>
    );
  }
  const href = linkHref(targetId, targetBlockId);
  if (onPeek)
    return (
      <a
        href={href}
        className="gauge-neutrino"
        {...hoverProps}
        onClick={(e) => {
          e.preventDefault();
          onPeek();
        }}
      >
        <span ref={contentRef}>{body}</span>
        {hover.card}
      </a>
    );
  return (
    <a
      href={href}
      className="gauge-link"
      {...hoverProps}
      onClick={(e) => {
        if (!onNavigate) return;
        e.preventDefault();
        onNavigate(href);
      }}
    >
      <span ref={contentRef}>{body}</span>
      {hover.card}
    </a>
  );
}

function NodeLinkInEditor(props: { targetId: string; targetBlockId: string; label: string; contentRef: Ref<HTMLSpanElement> }) {
  const router = useRouter();
  const existing = useContext(ExistingPagesContext);
  const peek = useContext(PeekContext);
  const target = existing?.[props.targetId];
  return (
    <NodeLinkView
      targetId={props.targetId}
      targetBlockId={props.targetBlockId}
      missing={!!existing && !target}
      contentRef={props.contentRef}
      card={target?.title ? { id: props.targetId, title: target.title, symbol: target.symbol ?? null, kind: target.kind ?? kindOfLevel(target.level), path: target.path ?? [] } : undefined}
      onNavigate={(href) => router.push(href)}
      onPeek={target?.level === "detail" && peek ? () => peek.open(props.targetId, props.label) : undefined}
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
        label={inlineContent.props.label}
        contentRef={contentRef}
      />
    ),
  },
);
