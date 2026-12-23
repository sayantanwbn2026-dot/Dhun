import { w } from "@/content/say";

/** The two halves of Side B: the studio, and the guitar processor. A browser settles who may listen when a page loads, so both load afresh. */
export const Switch = ({ here }: { here: "studio" | "guitar" }) =>
  <nav className="seg sw" aria-label={w("Studio or guitar")}><a href="/side-b" aria-current={here === "studio" ? "page" : undefined}>{w("Studio")}</a><a href="/guitar" aria-current={here === "guitar" ? "page" : undefined}>{w("Guitar")}</a></nav>;
