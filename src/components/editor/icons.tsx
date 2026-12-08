import type { ReactNode } from "react";

const icon = (children: ReactNode) => (
  <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

/** Icons for the "/" commands of our own, in the style of the built-in ones. */
export const PdfIcon = icon(
  <>
    <path d="M10.5 2H5a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V5.5z" />
    <path d="M10.5 2v3.5H14M6.5 9.5h5M6.5 12.5h3.5" />
  </>,
);
export const TabsIcon = icon(
  <>
    <path d="M2 7h14v7.5a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z" />
    <path d="M2 7V3.5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V7M9 3.5h2.5M14 3.5h1.5" />
  </>,
);
export const LatticeIcon = icon(
  <>
    <rect x="2" y="3" width="14" height="12" rx="1" />
    <path d="M2 7h14M2 11h14M7 3v12" />
  </>,
);
export const EquationIcon = icon(<path d="M13.5 5V3h-9l5 6-5 6h9v-2" />);
export const InlineMathIcon = icon(
  <>
    <path d="M2 9.5h1.8l2.2 5L9 3.5h7" />
    <path d="m10.5 8 4.5 6M15 8l-4.5 6" />
  </>,
);
