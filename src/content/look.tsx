import { createContext, useContext, type CSSProperties, type ReactNode } from "react";
import { LOOK } from "./defaults";
import { mediaUrl } from "./Pic";
import type { Block, Look } from "./types";

const LookOf = createContext<Look>(LOOK);
export const useLook = () => useContext(LookOf);
const Top = createContext(false);
/** The first section's heading names the page, unless a poster already does. */
export const useHeading = (): "h1" | "h2" => (useContext(Top) ? "h1" : "h2");
/** Headings inside a section are always one step below its own. */
export const useSubheading = (): "h2" | "h3" => (useContext(Top) ? "h2" : "h3");

/** Takes no room of its own. It hands its block a background, spacing and the screens it shows on. */
export function Looks({ b, top = false, children }: { b: Block; top?: boolean; children: ReactNode }) {
  const l = b.look, own = (v: string, plain: string) => (v === plain ? undefined : v);
  return (
    <LookOf.Provider value={l}>
      <Top.Provider value={top}><div className="bk" data-block={b.id} data-top={top || undefined} data-back={own(l.back, "none")} data-above={own(l.above, "own")} data-below={own(l.below, "own")} data-show={own(l.show, "all")}
        style={l.back === "picture" && l.picture ? ({ "--pic": `url("${mediaUrl(l.picture)}")` } as CSSProperties) : undefined}>{children}</div></Top.Provider>
    </LookOf.Provider>
  );
}
