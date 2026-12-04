"use client";

import { useSyncExternalStore } from "react";
import { readTheme, type Theme } from "@/lib/theme";

const subscribe = (onChange: () => void) => {
  const obs = new MutationObserver(onChange);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => obs.disconnect();
};

/** The current theme, following the `data-theme` attribute on <html>. */
export function useTheme(): Theme {
  return useSyncExternalStore(
    subscribe,
    () => readTheme(document.documentElement.dataset.theme),
    () => "dark",
  );
}

/** Particle screens (sidebar, fields, home) stay on a light surface until the page restyle, so their colours use the light palette. */
export const useSurfaceTheme = (): Theme => "light";
