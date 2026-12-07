import { APP_NAME } from "@/config/app";
import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, STIX_Two_Text } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { HeaderLogOut } from "@/components/HeaderLogOut";
import { ReviewCount } from "@/components/ReviewCount";
import { CommandPalette, PaletteButton } from "@/components/CommandPalette";
import { ThemeToggle } from "@/components/ThemeToggle";
import { THEME_COOKIE, WIDE_COOKIE } from "@/lib/theme";
import "katex/dist/katex.min.css";
import "./globals.css";

const serif = STIX_Two_Text({ variable: "--font-stix", subsets: ["latin"], style: ["normal", "italic"] });
const sans = IBM_Plex_Sans({ variable: "--font-plex", subsets: ["latin"], weight: ["400", "500", "600"] });
const mono = IBM_Plex_Mono({ variable: "--font-plexmono", subsets: ["latin"], weight: ["400", "500"] });

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  title: APP_NAME,
  description: "A map of what you know.",
};

/** The wordmark's glyph: a Feynman vertex, two fermion lines meeting a photon. */
function Vertex() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" fill="none" strokeWidth="1.5">
      <path d="M2 4 L13 13 L2 22" stroke="var(--ink)" />
      <path d="M13 13 q1.5 -3 3 -1.5 t3 -1.5 t3 -1.5 t3 -1.5" stroke="var(--accent)" />
      <circle cx="13" cy="13" r="2.4" fill="var(--ink)" />
    </svg>
  );
}

/** Applies the remembered theme and page width before the first paint (reading the cookie on the server would stop pages being pre-built). */
const THEME_SCRIPT = `(function(){var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark)/);if(m)document.documentElement.dataset.theme=m[1];if(/(?:^|; )${WIDE_COOKIE}=1/.test(document.cookie))document.documentElement.dataset.wide=""})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${serif.variable} ${sans.variable} ${mono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        <header className="relative z-10 flex h-14 items-center gap-2 border-b border-[var(--border)] bg-[var(--bg)] px-3 text-sm md:gap-7 md:px-6">
          <Link href="/" className="flex items-center gap-2.5 text-[var(--ink)]">
            <Vertex />
            <span className="max-md:sr-only font-serif text-[22px] font-semibold tracking-[.01em]">{APP_NAME}</span>
          </Link>
          <nav aria-label="Main" className="flex items-center md:gap-1.5">
            <Link href="/map" className="rounded-md px-1 py-2 md:px-3 text-[var(--muted)] hover:text-[var(--ink)]">Map</Link>
            <Suspense fallback={null}>
              <ReviewCount />
            </Suspense>
            <Link href="/settings" className="rounded-md px-1 py-2 md:px-3 text-[var(--muted)] hover:text-[var(--ink)]">Settings</Link>
          </nav>
          <div className="ml-auto flex items-center gap-1.5 whitespace-nowrap md:gap-3">
            <PaletteButton />
            <ThemeToggle />
            <Suspense fallback={null}>
              <HeaderLogOut />
            </Suspense>
          </div>
        </header>
        <div className="flex-1">{children}</div>
        <CommandPalette />
      </body>
    </html>
  );
}
