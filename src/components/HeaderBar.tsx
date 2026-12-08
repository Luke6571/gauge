"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** The header, except on the front page, which is one whole picture. */
export function HeaderBar({ children }: { children: ReactNode }) {
  return usePathname() === "/login" ? null : children;
}
