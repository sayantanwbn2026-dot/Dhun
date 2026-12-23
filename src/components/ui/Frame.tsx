import type { ReactNode } from "react";
import { useLook } from "@/content/look";

/** A section on the four-column grid, with the rules and nodes behind it. */
export function Frame({ id, label, dots, rules = "123", className = "", children }: {
  id?: string; label: string; dots?: boolean;
  /** Which column rules run the full height. Leave out any that would cross text. */
  rules?: string; className?: string; children: ReactNode;
}) {
  const look = useLook(), lines = { own: rules, none: "", middle: "2", all: "123" }[look.lines];
  return (
    <section id={look.anchor || id} aria-label={label} className={`frame ${className}`}>
      <Rules show={lines} />
      {(look.dots === "own" ? dots : look.dots === "on") && <div className="frame-dots" aria-hidden="true" />}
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
