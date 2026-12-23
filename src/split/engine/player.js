/*
  Plays the song and its instruments from one clock, so they can never drift
  apart. What comes out is the song itself, plus the difference each level makes:
  with everything on it is exactly the file that was opened.
*/
const ROOM = 2, FULL = 1 / 32767, AT = 0, PLAYS = 1, WAITS = 2, TOPS = 4;
class Player extends AudioWorkletProcessor {
  constructor() {
    super();
    this.song = null; this.at = 0; this.plays = false; this.want = -1; this.open = 0; this.loop = null; this.now = new Float64Array(6).fill(1); this.goal = new Float64Array(6).fill(1); this.hold = 1; this.waits = false; this.tops = new Float32Array(6);
    this.soft = 1 - Math.exp(-1 / (sampleRate * 0.006)); this.dip = Math.round(sampleRate * 0.004); this.step = 1 / this.dip; this.back = Math.exp(-1 / (sampleRate * 0.12));
    this.port.onmessage = ({ data: m }) => {
      if (m.do === "song") { this.song = m.mix ? { mix: new Int16Array(m.mix), parts: m.parts.map((b) => new Int16Array(b)), ready: new Int32Array(m.ready), said: new Float64Array(m.said), frames: m.frames, loud: m.loud, step: m.step } : null; this.at = 0; this.want = -1; this.plays = false; this.open = 0; this.loop = null; }
      else if (m.do === "play") this.plays = m.on;
      else if (m.do === "seek") { if (this.open > 0) this.want = m.at; else this.at = m.at; }
      else if (m.do === "gain") { for (let i = 0; i < 6; i++) this.goal[i] = m.v[i]; if (!this.plays) this.now.set(this.goal); }
      else if (m.do === "loop") this.loop = m.on ? [m.a, m.b] : null;
    };
  }
  process(_, [out]) {
    const s = this.song, L = out[0], R = out[1] ?? out[0]; if (!s) return true;
    const { mix, parts, frames, loud, ready, step } = s, n = L.length, { now, goal } = this, last = ready.length - 1, level = loud * FULL;
    // Once someone changes a part, the player only goes where the song has been taken apart, and waits there for a moment if it must.
    let same = true; for (let i = 0; i < 6; i++) if (Math.abs(goal[i] - goal[0]) > 1e-4 || Math.abs(now[i] - now[0]) > 1e-4) same = false;
    const has = (f) => same || Atomics.load(ready, Math.min(last, Math.max(0, Math.floor(f / step)))) === 1;
    this.waits = this.plays && this.want < 0 && !has(Math.min(frames - 1, this.at + n));
    this.tops.fill(0);
    for (let i = 0; i < n; i++) {
      const end = this.loop ? this.loop[1] : frames, turn = this.loop && this.at >= end - this.dip, go = this.plays && this.want < 0 && !this.waits && !turn;
      if (this.want >= 0 && this.open <= 0) { this.at = this.want; this.want = -1; if (!has(this.at)) this.waits = this.plays; }
      if (go) this.open = Math.min(1, this.open + this.step); else this.open = Math.max(0, this.open - this.step);
      for (let p = 0; p < 6; p++) now[p] += (goal[p] - now[p]) * this.soft;
      if (this.open <= 0) { if (turn && this.plays) this.at = this.loop[0]; L[i] = R[i] = 0; continue; }
      const o = this.at * 2, a = mix[o], b = mix[o + 1], rest = now[5]; let l = a * rest, r = b * rest, ra = a, rb = b;
      if (!same) for (let p = 0; p < 5; p++) { const x = parts[p][o] * ROOM, y = parts[p][o + 1] * ROOM, g = now[p]; ra -= x; rb -= y; l += (g - rest) * x; r += (g - rest) * y; const v = Math.abs(x * g); if (v > this.tops[p]) this.tops[p] = v; }
      const v = Math.abs(ra * rest); if (v > this.tops[5]) this.tops[5] = v;
      l *= level; r *= level;
      // Louder than full only happens when parts were turned up. It is held just under it, without a crackle.
      const top = Math.max(Math.abs(l), Math.abs(r)), room = top > 1 ? 1 / top : 1; this.hold = room < this.hold ? room : 1 - (1 - this.hold) * this.back; const g = this.open * (this.hold > 0.99999 ? 1 : this.hold);
      L[i] = l * g; R[i] = r * g;
      this.at++;
      if (this.at >= end) { if (this.loop) this.at = this.loop[0]; else { this.at = frames - 1; this.plays = false; this.open = 0; this.port.postMessage("end"); } }
    }
    const said = s.said; said[AT] = this.want >= 0 ? this.want : this.at; said[PLAYS] = this.plays ? 1 : 0; said[WAITS] = this.waits ? 1 : 0; for (let p = 0; p < 6; p++) said[TOPS + p] = Math.max(this.tops[p] * level, said[TOPS + p] * 0.93);
    return true;
  }
}
registerProcessor("split", Player);
