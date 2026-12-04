/** BlockNote's menu needs each group's items to be adjacent; merge ours into the default groups. */
export function groupItems<T extends { group?: string }>(items: T[]): T[] {
  const order: string[] = [];
  for (const i of items) if (!order.includes(i.group ?? "")) order.push(i.group ?? "");
  return order.flatMap((g) => items.filter((i) => (i.group ?? "") === g));
}
