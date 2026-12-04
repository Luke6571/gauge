/** Chosen order first (unordered last), then by name: the order of particles everywhere they are listed. */
export const byOrder = (a: { title: string; sort_order?: number | null }, b: { title: string; sort_order?: number | null }) => {
  const ao = a.sort_order ?? null, bo = b.sort_order ?? null;
  if (ao !== bo) return ao === null ? 1 : bo === null ? -1 : ao - bo;
  return a.title.localeCompare(b.title);
};
