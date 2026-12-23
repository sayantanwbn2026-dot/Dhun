import type { Layer } from "../model";
import { studio, type State } from "../studio";
import { CMD, type Act } from "./ui";
import { w } from "@/content/say";

/** The open block goes round and round on its own. */
export const cycling = (s: State) => { const x = studio.part; return !!x && s.loop && s.range?.[0] === x.at; };
/* What can be done to a block, or to several, in the one order used everywhere. */
export function blockActs(s: State): Act[] {
  const several = s.many.length > 1, l = studio.layer, x = studio.part, ids = new Set(studio.chosen), all = s.piece.layers.flatMap((q) => q.parts.filter((o) => ids.has(o.id)).map((o) => ({ l: q, x: o }))), song = all.every((o) => o.l.kind === "song"), quiet = all.length > 0 && all.every((o) => o.x.mute);
  return [
    { name: w("Duplicate"), keys: `${CMD}D`, note: w("A copy straight after"), run: () => studio.copyPart() },
    ...(song ? [] : [{ name: w("Linked copy"), note: w("Change one, and both change"), run: () => studio.copyPart(true) }]),
    ...(!several && x?.link && l ? [{ name: w("Make it its own"), note: w("No longer changes with the others"), run: () => studio.unlink() }] : []),
    ...(several ? [] : [{ name: w("Split at the line"), keys: "S", run: () => studio.split() }, { name: cycling(s) ? w("Stop looping it") : w("Loop this block"), run: () => studio.cycle() }]),
    { name: quiet ? w("Unmute") : w("Mute"), keys: "M", run: () => studio.mutePart() },
    { name: w("Copy"), keys: `${CMD}C`, apart: true, run: () => studio.keepParts() },
    { name: w("Cut"), keys: `${CMD}X`, run: () => studio.keepParts(true) },
    { name: w("Paste at the line"), keys: `${CMD}V`, off: !studio.canPaste, run: () => studio.pasteParts() },
    { name: w("Delete"), keys: "Del", apart: true, run: () => studio.dropPart() },
  ];
}
/** What can be done to a whole layer. */
export function layerActs(s: State, l: Layer): Act[] {
  const i = s.piece.layers.findIndex((x) => x.id === l.id);
  return [
    { name: w("Rename"), run: () => { studio.pick(l.id); requestAnimationFrame(() => { const el = document.querySelector<HTMLInputElement>(".ed-top h2 input"); el?.focus(); el?.select(); }); } },
    { name: l.kind === "song" ? w("Pitch and speed") : l.kind === "drums" ? w("Change the kit") : w("Change the instrument"), run: () => studio.pick(l.id, undefined, "sound") },
    { name: w("Copy layer"), run: () => studio.copyLayer(l.id) },
    { name: w("Move up"), apart: true, off: i <= 0, run: () => studio.shiftLayer(l.id, -1) },
    { name: w("Move down"), off: i >= s.piece.layers.length - 1, run: () => studio.shiftLayer(l.id, 1) },
    { name: w("Delete layer"), apart: true, run: () => studio.dropLayer(l.id) },
  ];
}
