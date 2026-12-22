import type { ReactNode } from "react";

/** A section on the four-column grid, with the rules and nodes behind it. */
export function Frame({ id, label, dots, rules = "123", className = "", children }: {
  id?: string; label: string; dots?: boolean;
  /** Which column rules run the full height. Leave out any that would cross text. */
  rules?: string; className?: string; children: ReactNode;
}) {
  return (
    <section id={id} aria-label={label} className={`frame ${className}`}>
      <Rules show={rules} />
      {dots && <div className="frame-dots" aria-hidden="true" />}
      {children}
    </section>
  );
}

/** All three nodes always show, so the grid reads across sections. */
export function Rules({ show }: { show: string }) {
  return (
    <div className="frame-rules" aria-hidden="true">
      {["1", "2", "3"].map((n) => <i key={n} data-stub={!show.includes(n) || undefined} />)}
    </div>
  );
}
