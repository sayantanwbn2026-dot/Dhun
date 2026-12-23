import { studio, type State } from "../studio";
import { CMD, type Act } from "./ui";
import { w } from "@/content/say";

/* What can be done to a block, or to several, in the one order used everywhere. */
export function blockActs(s: State): Act[] {
  const several = s.many.length > 1, l = studio.layer, x = studio.part, ids = new Set(studio.chosen), all = s.piece.layers.flatMap((q) => q.parts.filter((o) => ids.has(o.id)).map((o) => ({ l: q, x: o }))), song = all.every((o) => o.l.kind === "song"), quiet = all.length > 0 && all.every((o) => o.x.mute);
  return [
    { name: w("Duplicate"), keys: `${CMD}D`, note: w("A copy straight after"), run: () => studio.copyPart() },
    ...(song ? [] : [{ name: w("Linked copy"), note: w("Change one, and both change"), run: () => studio.copyPart(true) }]),
    ...(!several && x?.link && l ? [{ name: w("Make it its own"), note: w("No longer changes with the others"), run: () => studio.unlink() }] : []),
    ...(several ? [] : [{ name: w("Split at the line"), keys: "S", run: () => studio.split() }]),
    { name: quiet ? w("Unmute") : w("Mute"), keys: "M", run: () => studio.mutePart() },
    { name: w("Copy"), keys: `${CMD}C`, apart: true, run: () => studio.keepParts() },
    { name: w("Cut"), keys: `${CMD}X`, run: () => studio.keepParts(true) },
    { name: w("Paste at the line"), keys: `${CMD}V`, off: !studio.canPaste, run: () => studio.pasteParts() },
    { name: w("Delete"), keys: "Del", apart: true, run: () => studio.dropPart() },
  ];
}
