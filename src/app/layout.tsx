import { APP_NAME } from "@/config/app";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { ReviewCount } from "@/components/ReviewCount";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  title: APP_NAME,
  description: "A map of what you know.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <header className="flex items-center gap-6 border-b px-6 py-3 text-sm">
          <Link href="/" className="font-semibold">{APP_NAME}</Link>
          <Link href="/map" className="text-neutral-500 hover:text-black">Map</Link>
          <Suspense fallback={null}>
            <ReviewCount />
          </Suspense>
          <Link href="/settings" className="ml-auto text-neutral-500 hover:text-black">Storage</Link>
        </header>
        <div className="flex-1">{children}</div>
      </body>
    </html>
  );
}
