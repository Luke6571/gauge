"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { LinkTarget } from "@/lib/notes";
import { kindOfLevel, kindWord } from "@/lib/particles";

const label = (t: LinkTarget) => (t.heading ? `${t.nodeTitle} › ${t.heading}` : t.nodeTitle);

/** Small search box shown next to selected text: choose the page (or section) the text should link to. */
export function LinkPicker({
  initialQuery,
  search,
  onPick,
  onClose,
  style,
}: {
  initialQuery: string;
  search: (query: string) => Promise<LinkTarget[]>;
  onPick: (target: LinkTarget) => void;
  onClose: () => void;
  style?: CSSProperties;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<LinkTarget[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      const r = await search(query);
      if (!cancelled) setResults(r);
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, search]);

  return (
    <div
      role="dialog"
      aria-label="Link to particle"
      className="z-50 w-80 rounded-lg border bg-white p-2 text-sm shadow-lg"
      style={style}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <input
        type="search"
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
          if (e.key === "Enter" && results?.length) {
            e.preventDefault();
            onPick(results[0]);
          }
        }}
        placeholder="Link to particle…"
        className="mb-1 w-full rounded border px-2 py-1 outline-none focus:border-blue-500"
      />
      <ul role="listbox" className="max-h-64 overflow-y-auto">
        {results?.map((t) => (
          <li
            key={`${t.nodeId}:${t.blockId}`}
            role="option"
            aria-selected={false}
            aria-label={label(t)}
            onMouseDown={(e) => {
              e.preventDefault();
              onPick(t);
            }}
            className="cursor-pointer rounded px-2 py-1 hover:bg-blue-50"
          >
            <span>{t.heading ? <>{t.nodeTitle} <span className="text-neutral-400">›</span> {t.heading}</> : t.nodeTitle}</span>
            <span className="ml-2 text-xs text-neutral-400">{t.heading ? "section" : kindWord(kindOfLevel(t.level))}</span>
          </li>
        ))}
        {results && !results.length && <li className="px-2 py-1 text-neutral-400">No matching particles</li>}
      </ul>
    </div>
  );
}
