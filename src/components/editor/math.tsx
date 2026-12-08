import katex from "katex";
import { useMemo } from "react";

/** KaTeX's HTML for some LaTeX, or why it doesn't parse. */
export function renderTex(tex: string, display = false): { html: string } | { error: string } {
  try {
    return { html: katex.renderToString(tex || "\\square", { displayMode: display, throwOnError: true, output: "html" }) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

/** Renders LaTeX; malformed input shows a small error instead of breaking the editor. */
export function MathView({ tex, display = false }: { tex: string; display?: boolean }) {
  const result = useMemo(() => renderTex(tex, display), [tex, display]);

  if ("error" in result) {
    return (
      <span role="alert" className="rounded bg-red-500/10 px-1 font-mono text-xs text-[var(--bad)]" title={result.error}>
        {tex} — {result.error}
      </span>
    );
  }
  const Tag = display ? "div" : "span";
  return <Tag className={display ? "my-2 overflow-x-auto text-center" : ""} dangerouslySetInnerHTML={{ __html: result.html }} />;
}
