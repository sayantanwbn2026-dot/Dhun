import { useMemo, useSyncExternalStore } from "react";

export const DAY = 86_400_000;
const never = () => () => {}, today = () => new Date().toDateString();

/** Same day `n` months on, or the last day of a shorter month. UTC, so no clock changes. */
export function monthsOn(start: Date, n: number) {
  const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + n, 1));
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(start.getUTCDate(), last));
  return d;
}
const long = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
/** Keep "21 December" together; the year may drop to the next line. */
export const dayOf = (d: Date) => long.format(d).replace(" ", "\u00a0");

/** Today, as a day without a time. The date is only known in the browser; a prerendered page leaves it out. */
export function useToday() {
  const stamp = useSyncExternalStore(never, today, () => null);
  return useMemo(() => { const now = stamp ? new Date(stamp) : null; return now && new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())); }, [stamp]);
}
/** The last day of a plan that starts today, written out. */
export function useLastDay(months: number) {
  const start = useToday();
  return start && dayOf(new Date(+monthsOn(start, months) - DAY));
}
