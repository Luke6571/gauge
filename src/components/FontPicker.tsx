"use client";

import { useSyncExternalStore } from "react";
import { FONT_COOKIE, FONTS, readFont, type FontId } from "@/lib/theme";

const subscribe = (onChange: () => void) => {
  const obs = new MutationObserver(onChange);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-font"] });
  return () => obs.disconnect();
};

const choose = (id: FontId) => {
  document.cookie = `${FONT_COOKIE}=${id}; path=/; max-age=31536000; samesite=lax`;
  document.documentElement.dataset.font = id;
};

/** Settings: which fonts the app is set in. Each choice is shown in its own. */
export function FontPicker() {
  const font = useSyncExternalStore<FontId>(subscribe, () => readFont(document.documentElement.dataset.font), () => "original");
  return (
    <fieldset>
      <legend className="mb-2 text-sm">Font</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {FONTS.map((f) => (
          <label
            key={f.id}
            data-font={f.id}
            className="flex cursor-pointer items-start gap-3 rounded-lg border border-[var(--border)] px-3 py-2.5 hover:bg-[var(--chip)] has-checked:border-[var(--accent)] has-checked:bg-[var(--chip)]"
          >
            <input type="radio" name="font" value={f.id} checked={font === f.id} onChange={() => choose(f.id)} className="mt-1.5" />
            <span className="min-w-0">
              <span className="block font-serif text-lg font-semibold">{f.name}</span>
              <span className="block text-sm text-[var(--muted)]" style={{ fontFamily: "var(--face-text)" }}>{f.about}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
