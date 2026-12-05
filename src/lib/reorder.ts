/** `ids` with `dragged` moved to just before `before` (null: to the end). Unknown ids leave the list as it is. */
export function moveInList(ids: string[], dragged: string, before: string | null): string[] {
  if (!ids.includes(dragged) || (before !== null && !ids.includes(before)) || dragged === before) return ids;
  const rest = ids.filter((id) => id !== dragged);
  const at = before === null ? rest.length : rest.indexOf(before);
  return [...rest.slice(0, at), dragged, ...rest.slice(at)];
}
