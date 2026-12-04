import Link from "next/link";

/** One quiet line under the title: which particles interact with this one through their text. */
export function Backlinks({ links }: { links: { id: string; title: string; text: string }[] }) {
  if (!links.length) return null;
  return (
    <p className="text-sm text-neutral-500" data-testid="backlinks">
      Interactions:{" "}
      {links.map((l, i) => (
        <span key={l.id}>
          {i > 0 && ", "}
          <Link href={`/node/${l.id}`} className="gauge-link" title={l.text ? `“${l.text}”` : undefined}>
            {l.title}
          </Link>
        </span>
      ))}
    </p>
  );
}
