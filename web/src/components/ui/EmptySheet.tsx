import type { ReactNode } from "react";

/** The empty state: a 1px ruled-sheet line drawing (a bahi-khata page with its money column). */
export default function EmptySheet({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <svg viewBox="0 0 96 72" aria-hidden="true" focusable="false">
        <rect x="4.5" y="6.5" width="80" height="60" rx="2" />
        <line x1="4.5" y1="18.5" x2="84.5" y2="18.5" />
        <line x1="4.5" y1="30.5" x2="84.5" y2="30.5" />
        <line x1="4.5" y1="42.5" x2="84.5" y2="42.5" />
        <line x1="4.5" y1="54.5" x2="84.5" y2="54.5" />
        <line x1="64.5" y1="6.5" x2="64.5" y2="66.5" />
        <line x1="67.5" y1="6.5" x2="67.5" y2="66.5" />
      </svg>
      <div>{children}</div>
    </div>
  );
}
