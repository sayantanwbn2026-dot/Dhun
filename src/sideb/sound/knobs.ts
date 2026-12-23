/** Controls that are set once, or moved along with the music and put back when it stops. */
export class Knobs<K extends string | number> {
  private ties: { key: K; p: AudioParam; f: (v: number) => number; last: number }[] = [];
  /** Lets one value move one control. */
  tie(key: K, p: AudioParam, f: (v: number) => number, v: number) { const x = f(v); p.value = x; this.ties.push({ key, p, f, last: x }); }
  set(key: K, v: number, t: number) {
    for (const x of this.ties) if (x.key === key) {
      const y = x.f(v); if (y === x.last) continue;
      if (Number.isNaN(x.last)) x.p.cancelScheduledValues(t);
      x.last = y; if (t > 0) x.p.setTargetAtTime(y, t, 0.014); else x.p.value = y;
    }
  }
  /** On its way from a to b between two moments. */
  slide(key: K, a: number, b: number, t0: number, t1: number) { for (const x of this.ties) if (x.key === key) { x.p.setValueAtTime(x.f(a), t0); if (a !== b) x.p.linearRampToValueAtTime(x.f(b), t1); x.last = NaN; } }
  /** Whatever was moving goes back to where it is set. */
  still(at: (key: K) => number, t: number) { for (const x of this.ties) if (Number.isNaN(x.last)) { x.p.cancelScheduledValues(t); x.last = x.f(at(x.key)); x.p.setTargetAtTime(x.last, t, 0.014); } }
}
