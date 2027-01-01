/** The shape of a note while it is on its way. */
export function NoteBones({ title = true }: { title?: boolean }) {
  return (
    <div className="gauge-bones" role="status" aria-label="Opening">
      {title && <b />}
      <i style={{ width: "92%" }} /> <i style={{ width: "97%" }} /> <i style={{ width: "58%" }} />
      <i style={{ width: "24%", height: 20, marginTop: 34 }} />
      <i style={{ width: "88%" }} /> <i style={{ width: "94%" }} /> <i style={{ width: "40%" }} />
    </div>
  );
}

/** The map while it is on its way: a charge going round its field. */
export const Orbit = () => (
  <div className="gauge-orbit" role="status" aria-label="Opening">
    <svg width="84" height="84" viewBox="0 0 84 84" fill="none" stroke="currentColor" aria-hidden="true">
      <circle cx="42" cy="42" r="36" strokeWidth="1.6" strokeDasharray="1.6 7.6" strokeLinecap="round" />
      <circle cx="42" cy="42" r="5" fill="var(--accent)" stroke="none" />
      <circle cx="78" cy="42" r="3.6" fill="var(--ink)" stroke="none" />
    </svg>
  </div>
);
