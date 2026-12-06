/** A map panel's heading, which collapses and expands it. */
export function PanelHeading({ title, collapsed, onToggle }: { title: string; collapsed: boolean; onToggle(): void }) {
  return (
    <button
      type="button"
      aria-expanded={!collapsed}
      aria-label={`${title} panel`}
      onClick={onToggle}
      className={`-mx-3.5 -mt-3.5 flex h-10 w-[calc(100%+28px)] items-center justify-between rounded-[10px] px-3.5 font-mono text-[11px] font-semibold uppercase tracking-[.12em] text-[var(--muted)] hover:text-[var(--ink)] ${collapsed ? "-mb-3.5" : ""}`}
    >
      {title}
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" className={collapsed ? "-rotate-90" : ""}>
        <path d="M2.5 4.5 6 8l3.5-3.5" />
      </svg>
    </button>
  );
}
