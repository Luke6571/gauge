/** Minimal in-memory stand-in for the supabase-js query builder (only what the data layer uses). */
type Row = Record<string, unknown>;
type Filter = (r: Row) => boolean;

export function fakeSupabase(
  tables: Record<string, Row[]> = {},
  log: string[] = [],
  rpcs: Record<string, (args: Record<string, unknown>) => unknown> = {},
) {
  const db: Record<string, Row[]> = tables;
  let seq = 0;

  function from(table: string) {
    db[table] ??= [];
    let op: "select" | "insert" | "update" | "delete" | "upsert" = "select";
    let conflictOn: string | undefined;
    let payload: Row | Row[] | undefined;
    const filters: Filter[] = [];
    const orderBy: string[] = [];
    let limitN: number | undefined;
    let span: [number, number] | undefined;
    let mode: "many" | "single" | "maybe" = "many";

    const run = () => {
      const rows = db[table];
      let result: Row[];
      if (op === "upsert") {
        // ON CONFLICT (conflictOn) DO UPDATE with the given columns; returns the stored row either way.
        result = (Array.isArray(payload) ? payload : [payload!]).map((r) => {
          const found = rows.find((x) => x[conflictOn!] === r[conflictOn!]);
          if (found) return Object.assign(found, r);
          const fresh = { id: `id${++seq}`, ...r };
          rows.push(fresh);
          return fresh;
        });
      } else if (op === "insert") {
        const list = (Array.isArray(payload) ? payload : [payload!]).map((r) => ({ id: `id${++seq}`, ...r }));
        rows.push(...list);
        result = list;
      } else {
        result = rows.filter((r) => filters.every((f) => f(r)));
        if (op === "update") result.forEach((r) => Object.assign(r, payload));
        if (op === "delete") db[table] = rows.filter((r) => !result.includes(r));
      }
      log.push(`${op}:${table}`);
      if (orderBy.length)
        result = [...result].sort((a, b) => orderBy.reduce((way, c) => way || String(a[c]).localeCompare(String(b[c])), 0));
      if (span) result = result.slice(span[0], span[1] + 1);
      if (limitN !== undefined) result = result.slice(0, limitN);
      if (op === "select") result = result.slice(0, 1000); // as the real database does
      if (mode === "single") return result.length === 1 ? { data: result[0], error: null } : { data: null, error: { message: "not single" } };
      if (mode === "maybe") return { data: result[0] ?? null, error: null };
      return { data: result, error: null };
    };

    const b = {
      select: () => b,
      insert: (r: Row | Row[]) => ((op = "insert"), (payload = r), b),
      update: (r: Row) => ((op = "update"), (payload = r), b),
      upsert: (r: Row | Row[], o: { onConflict: string }) => ((op = "upsert"), (payload = r), (conflictOn = o.onConflict), b),
      delete: () => ((op = "delete"), b),
      eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), b),
      is: (c: string, v: unknown) => (filters.push((r) => (r[c] ?? null) === v), b),
      in: (c: string, vs: unknown[]) => (filters.push((r) => vs.includes(r[c])), b),
      lt: (c: string, v: string) => (filters.push((r) => String(r[c]) < v), b),
      neq: (c: string, v: unknown) => (filters.push((r) => r[c] !== v), b),
      ilike: (c: string, pattern: string) => {
        const re = new RegExp("^" + pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*") + "$", "i");
        return filters.push((r) => re.test(String(r[c] ?? ""))), b;
      },
      order: (c: string) => (orderBy.push(c), b),
      range: (from: number, to: number) => ((span = [from, to]), b),
      limit: (n: number) => ((limitN = n), b),
      single: () => ((mode = "single"), b),
      maybeSingle: () => ((mode = "maybe"), b),
      then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => Promise.resolve().then(run).then(res, rej),
    };
    return b;
  }

  async function rpc(name: string, args: Record<string, unknown>) {
    log.push(`rpc:${name}`);
    if (!rpcs[name]) return { data: null, error: { message: `no fake rpc ${name}` } };
    return { data: rpcs[name](args), error: null };
  }

  return { from, rpc, db: () => db, log };
}
