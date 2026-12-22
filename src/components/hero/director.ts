/**
 * What the one 3D record is doing. The scene writes it, the renderer reads it.
 * p runs from 0 (front page, Side A) to 1 (console, Side B).
 */
export const director = {
  p: 0,
  /** Is the console showing an instrument that uses the record? */
  vinyl: true,
  compact: false,
  /** The checkout is open over the page, so drawing can wait. */
  still: false,
};
export const span = (p: number, a: number, b: number) => { const t = Math.max(0, Math.min(1, (p - a) / (b - a))); return t * t * (3 - 2 * t); };
