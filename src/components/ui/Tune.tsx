import { useEffect, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";
import { w } from "@/content/say";
import { useContent } from "@/content/store";
import { stopTune, toggleTune, useTune } from "@/lib/tune";

/** Pages with their own sound, or without the bar that holds the pause button. */
const QUIET = /^\/((admin|dashboard|desk|checkout|order|side-b|studio|guitar|splitter|tuner|sign-in|welcome|account|preview)(\/|$)|gift\/.)/;
/** The music goes along from page to page, and stops at the ones where it has no place. */
export function TuneHost() {
  const path = useRouterState({ select: (s) => s.location.pathname }), { site } = useContent();
  useEffect(() => { if (!site.tune || QUIET.test(path)) stopTune(); }, [path, site.tune]);
  return null;
}

/** Three bars that move while it plays, and a triangle while it doesn't. */
export const PlayMark = ({ on }: { on: boolean }) => <span className="play-mark" data-on={on || undefined} aria-hidden="true"><i /><i /><i /></span>;

/** Puts the needle down, and lifts it. */
export function TuneButton({ className, children }: { className: string; children?: ReactNode }) {
  const is = useTune(), { site } = useContent();
  if (!site.tune) return null;
  return (
    <button type="button" className={className} data-is={is} aria-pressed={children ? is !== "off" : undefined} aria-label={children ? w("Play the tune") : undefined} onClick={() => void toggleTune()}>
      {children}<PlayMark on={is !== "off"} />{!children && <span>{is === "off" ? w("Play the tune") : w("Pause")}</span>}
    </button>
  );
}
