import katex from "katex";
import { useMemo } from "react";

/** Renders LaTeX; malformed input shows a small error instead of breaking the editor. */
export function MathView({ tex, display = false }: { tex: string; display?: boolean }) {
  const result = useMemo(() => {
    try {
      return { html: katex.renderToString(tex || "\\square", { displayMode: display, throwOnError: true, output: "html" }) };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  }, [tex, display]);

  if ("error" in result) {
    return (
      <span role="alert" className="rounded bg-red-500/10 px-1 font-mono text-xs text-red-500" title={result.error}>
        {tex} — {result.error}
      </span>
    );
  }
  const Tag = display ? "div" : "span";
  return <Tag className={display ? "my-2 overflow-x-auto text-center" : ""} dangerouslySetInnerHTML={{ __html: result.html }} />;
}
