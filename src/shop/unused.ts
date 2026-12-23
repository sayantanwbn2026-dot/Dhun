const DAY = 86_400_000;
/**
 * What the unused days of a plan are worth, rounded in the buyer's favour. null
 * when nothing has been used yet or nothing is left: then it is all or nothing.
 */
export function unusedPart(amount: number, from: number, to: number, now: number): number | null {
  const all = Math.round((to - from) / DAY), left = Math.min(all, Math.ceil(Math.max(0, to - now) / DAY));
  if (all < 1) return null;
  const part = Math.ceil((amount * left) / all);
  return part > 0 && part < amount ? part : null;
}
