"use client";

import Link from "next/link";
import { createContext, useContext } from "react";
import { createReactBlockSpec } from "@blocknote/react";
import type { ParticleKind } from "@/lib/particles";
import { ParticleGlyph } from "../ParticleGlyph";
import { SymbolTex } from "../SymbolTex";

export type ParticleInfo = { title: string; symbol: string | null; kind: ParticleKind };

/** The particles that page blocks on this screen point at (a hadron's quarks), by id. */
export const ParticlesContext = createContext<Record<string, ParticleInfo>>({});

function ParticlePageView({ nodeId }: { nodeId: string }) {
  const p = useContext(ParticlesContext)[nodeId];
  if (!p) return <span className="text-sm text-[var(--muted)]" contentEditable={false}>Missing particle</span>;
  return (
    <Link
      href={`/node/${nodeId}`}
      contentEditable={false}
      // Inline style: BlockNote's own link colour and underline would otherwise win over classes.
      style={{ color: "inherit", textDecoration: "none" }}
      className="inline-flex items-center gap-2 rounded px-1 py-0.5 font-medium hover:bg-[var(--chip)]"
    >
      <ParticleGlyph kind={p.kind} size={14} />
      <span>{p.title}</span>
      {p.symbol && <SymbolTex tex={p.symbol} className="text-[var(--muted)]" />}
    </Link>
  );
}

/** A quark inside its hadron's text, like a sub-page: click to open it. */
export const ParticlePage = createReactBlockSpec(
  { type: "particlePage", propSchema: { nodeId: { default: "" } }, content: "none" },
  { render: ({ block }) => <ParticlePageView nodeId={block.props.nodeId} /> },
);
