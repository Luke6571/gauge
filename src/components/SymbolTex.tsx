import { symbolHtml } from "@/lib/symbol";

/** A particle's symbol in KaTeX, or its raw text when the TeX doesn't parse. */
export function SymbolTex({ tex, className = "" }: { tex: string | null | undefined; className?: string }) {
  if (!tex) return null;
  const html = symbolHtml(tex);
  if (!html) return <span className={`font-mono ${className}`}>{tex}</span>;
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}
