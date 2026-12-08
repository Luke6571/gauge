"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const PAGES = [
  ["/map", "Map"],
  ["/review", "Review"],
  ["/settings", "Settings"],
] as const;

function Links({ path }: { path: string | null }) {
  return (
    <nav aria-label="Main" className="flex items-center gap-2 md:gap-6">
      {PAGES.map(([href, label]) => (
        <Link key={href} href={href} data-label={label} aria-current={path === href ? "page" : undefined} className="gauge-nav">
          {label}
        </Link>
      ))}
    </nav>
  );
}

/** Map, Review and Settings; the one you are on is slightly bolder. */
export function HeaderNav() {
  return <Links path={usePathname()} />;
}

/** The same links before the address is known. */
export const HeaderNavFallback = () => <Links path={null} />;
