const PAGE = 1000;

type Answer = { data: unknown[] | null; error: unknown };
type Query = PromiseLike<Answer> & { order(column: string): Query; range(from: number, to: number): Query };

/**
 * Every row a query finds. The database answers with at most 1,000 rows and says nothing about the rest,
 * so whole-table reads go page by page. `query` builds a fresh query for each page; `id` settles its order.
 */
export async function everyRow<T>(query: () => unknown): Promise<{ data: T[]; error: null } | { data: null; error: unknown }> {
  const all: T[] = [];
  for (;;) {
    const { data, error } = await (query() as Query).order("id").range(all.length, all.length + PAGE - 1);
    if (error) return { data: null, error };
    all.push(...((data ?? []) as T[]));
    if ((data ?? []).length < PAGE) return { data: all, error: null };
  }
}
