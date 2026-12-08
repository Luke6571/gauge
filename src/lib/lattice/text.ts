import { calcFor, parseLattice } from "./model";

/** A lattice as words, for search and Claude: each table's name, then a line per row. */
export function latticeText(data: string): string {
  const l = parseLattice(data);
  if (!l) return "";
  return l.tables
    .flatMap((t) => {
      const calc = calcFor(t);
      const rows = t.rows.flatMap((r) => {
        const cells = t.columns.flatMap((c) => {
          const s = calc.text(c, r).replace(/\s+/g, " ").trim();
          return s ? [`${c.name}: ${s}`] : [];
        });
        // A number alone isn't worth a line.
        return Object.keys(r.cells).length ? [cells.join("; ")] : [];
      });
      return rows.length ? [t.name, ...rows] : [];
    })
    .join("\n");
}
