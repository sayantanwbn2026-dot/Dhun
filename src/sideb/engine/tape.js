/*
  THE TAPE
  Runs beside the page, on the audio clock. It hands over what comes in with the
  exact moment it came in, so a busy page never loses or shifts a recording.
*/
const LONG = 1024;
class Tape extends AudioWorkletProcessor {
  constructor() {
    super();
    this.roll = false; this.fill = 0; this.from = 0; this.wide = 1; this.x = [new Float32Array(LONG), new Float32Array(LONG)];
    this.port.onmessage = (e) => { this.roll = e.data; };
  }
  process([input]) {
    if (!this.fill) { this.from = currentFrame; this.wide = 1; }
    const n = input.length ? input[0].length : 128;
    for (let c = 0; c < 2; c++) { const y = input[c]; if (y) { this.x[c].set(y, this.fill); if (c) this.wide = 2; } else this.x[c].fill(0, this.fill, this.fill + n); }
    this.fill += n;
    if (this.fill >= LONG) {
      const top = this.x.map((x) => { let t = 0; for (const v of x) { const a = v < 0 ? -v : v; if (a > t) t = a; } return t; });
      const x = this.roll ? this.x.slice(0, this.wide).map((v) => v.slice()) : null;
      this.port.postMessage({ from: this.from, top: top.slice(0, this.wide), x }, x ? x.map((v) => v.buffer) : []);
      this.fill = 0;
    }
    return true;
  }
}
registerProcessor("tape", Tape);
