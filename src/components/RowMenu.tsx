"use client";

import { useState } from "react";
import { movesFor, type Move } from "@/lib/moves";
import { KIND_LABEL, kindWord, kindsUnder, type ParticleKind } from "@/lib/particles";
import { explainMove, MOVE_LABEL } from "./MoveBox";
import { PopItem, PopMenu } from "./PopMenu";

export type RowAction = { add: ParticleKind } | { move: Move } | "rename" | "symbol" | "colour" | "font" | "hide" | "delete";

const line = <hr className="my-1 border-[var(--border)]" />;

/** A particle's ⋯ menu: add what fits inside, rename, symbol, its moves, a field's looks, and delete (in red). */
export function RowMenu({
  anchor,
  kind,
  hidden,
  fieldTitle,
  inTitle,
  onPick,
  onClose,
}: {
  anchor: DOMRect;
  kind: ParticleKind;
  /** A field kept off the map. */
  hidden: boolean;
  fieldTitle: string;
  /** What it sits in, if anything. */
  inTitle?: string;
  onPick: (a: RowAction) => void;
  onClose: () => void;
}) {
  const [hint, setHint] = useState<Move | null>(null);
  const adds = kindsUnder(kind);
  const moves = movesFor(kind);
  return (
    <PopMenu anchor={anchor} onClose={onClose}>
      <p className="px-3 pb-1.5 pt-2 text-[13px] text-[var(--muted)] [overflow-wrap:anywhere]">
        {KIND_LABEL[kind]}
        {inTitle && ` in ${inTitle}`}
      </p>
      {adds.map((k) => (
        <PopItem key={k} icon="add" label={`Add ${kindWord(k)}`} onPick={() => onPick({ add: k })} />
      ))}
      {adds.length > 0 && line}
      <PopItem icon="rename" label="Rename" onPick={() => onPick("rename")} />
      <PopItem icon="symbol" label="Symbol" onPick={() => onPick("symbol")} />
      {kind === "field" && (
        <>
          <PopItem icon="colour" label="Colour" onPick={() => onPick("colour")} />
          <PopItem icon="font" label="Font" onPick={() => onPick("font")} />
          <PopItem icon="hide" label={hidden ? "Show on the map" : "Hide from the map"} onPick={() => onPick("hide")} />
        </>
      )}
      {moves.length > 0 && line}
      {moves.map((m) => (
        <PopItem key={m} icon={m} label={MOVE_LABEL[m]} onPick={() => onPick({ move: m })} onHint={(on) => setHint((h) => (on ? m : h === m ? null : h))} />
      ))}
      {moves.length > 0 && line}
      <PopItem icon="delete" label="Delete" danger onPick={() => onPick("delete")} />
      {/* What the move under the pointer does: beside the menu, so nothing in it shifts. */}
      {hint && (
        <p role="note" className="gauge-pop gauge-rise absolute bottom-0 right-full mr-1 hidden w-44 px-3 py-2 text-xs text-[var(--muted)] data-[side=right]:left-full data-[side=right]:right-auto data-[side=right]:ml-1 sm:block" data-side={anchor.left < window.innerWidth / 2 ? "right" : "left"}>
          {explainMove(hint, fieldTitle)}
        </p>
      )}
    </PopMenu>
  );
}
