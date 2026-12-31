import { w } from "@/content/say";

const STAR = "M12 2.6l2.9 6.1 6.7.9-4.9 4.6 1.2 6.6L12 17.6l-5.9 3.2 1.2-6.6L2.4 9.6l6.7-.9z";
/** Five stars, filled as far as `n` goes. Read aloud as a number. */
export function Stars({ n }: { n: number }) {
  return <span className="stars" role="img" aria-label={w("{n} out of 5 stars", { n: Math.round(n * 10) / 10 })}>{[0, 1, 2, 3, 4].map((i) => <Star key={i} part={Math.max(0, Math.min(1, n - i))} />)}</span>;
}
export const Star = ({ part }: { part: number }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={STAR} /><path d={STAR} data-full="" style={{ clipPath: `inset(0 ${(1 - part) * 100}% 0 0)` }} /></svg>;
