/** A map panel's heading, which collapses and expands it. */
export function PanelHeading({ title, collapsed, onToggle }: { title: string; collapsed: boolean; onToggle(): void }) {
  return (
    <button
      type="button"
      aria-expanded={!collapsed}
      aria-label={`${title} panel`}
      onClick={onToggle}
      className="flex h-9 items-center gap-2 text-sm text-[var(--muted)] hover:text-[var(--ink)]"
    >
      {title}
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" className={collapsed ? "-rotate-90" : ""}>
        <path d="M2.5 4.5 6 8l3.5-3.5" />
      </svg>
    </button>
  );
}
