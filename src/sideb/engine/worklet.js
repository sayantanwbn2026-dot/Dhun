/* Runs on the audio thread. Served as a file of its own, so the page can forbid scripts from anywhere else. */
const TAPS = 16, PHASES = 512, BLEND = 256;
/* A windowed sinc for every fraction of a sample. At normal speed the fraction is zero and the file comes out untouched. */
const SINC = new Float32Array((PHASES + 1) * TAPS);
for (let p = 0; p <= PHASES; p++) {
  let sum = 0;
  for (let j = 0; j < TAPS; j++) {
    const x = j - (TAPS / 2 - 1) - p / PHASES, w = Math.abs(x) < TAPS / 2 ? 0.42 + 0.5 * Math.cos((2 * Math.PI * x) / TAPS) + 0.08 * Math.cos((4 * Math.PI * x) / TAPS) : 0;
    sum += SINC[p * TAPS + j] = (Math.abs(x) < 1e-9 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)) * w;
  }
  for (let j = 0; j < TAPS; j++) SINC[p * TAPS + j] /= sum;
}

/*
  `slip` only ever counts up, because the beat is counted from it. Where the
  needle really is comes from `off`, moved by a jump, and from `loop`.
*/
const pair = (b) => (b.length > 1 ? b : [b[0], b[0]]);
class Deck extends AudioWorkletProcessor {
  constructor({ processorOptions: o } = {}) {
    super();
    this.b = null; this.pos = 0; this.slip = 0; this.rate = 0; this.motor = 0; this.want = 0; this.at = 0; this.end = false;
    this.hand = false; this.goal = 0; this.aim = 0; this.step = 0; this.fade = 1; this.jump = false; this.k = 0; this.g = 0;
    this.off = 0; this.next = null; this.loop = null; this.once = false;
    // For making a file there is nobody to send messages, so everything is known at the start.
    this.quiet = !!(o && o.buf);
    if (this.quiet) { this.b = pair(o.buf); this.motor = this.want = this.rate = o.now; this.g = 1; this.once = true; }
    this.port.onmessage = ({ data: m }) => {
      if (m.buf) { this.b = pair(m.buf); this.pos = this.slip = m.from || 0; this.once = !!m.once; }
      if ('at' in m) this.at = m.at;
      if ('motor' in m) this.want = m.motor;
      if ('now' in m) { this.motor = this.want = this.rate = m.now; this.g = 1; }
      if ('move' in m) { this.goal += m.move; this.step = (this.goal - this.aim) / (sampleRate * 0.018); }
      if (m.grab) { this.hand = true; this.goal = this.aim = this.pos; this.step = 0; }
      if (m.drop) { this.hand = false; this.jump = true; }
      // A jump is heard, so it fades. Letting a loop go lands on the same spot, so it does not.
      if ('jump' in m) { this.next = { off: m.jump, loop: m.loop }; this.jump = true; }
      else if ('loop' in m) { this.loop = m.loop; if ('off' in m) this.off = m.off; }
      if (m.end) { this.end = true; this.b = null; }
    };
  }
  read(ch, p) {
    const n = ch.length, i = Math.floor(p), f = (p - i) * PHASES, k = Math.floor(f), t = f - k, a = k * TAPS, from = i - (TAPS / 2 - 1);
    let v = 0;
    if (from >= 0 && from + TAPS <= n) {
      if (f < 0.01) return ch[i];
      for (let j = 0; j < TAPS; j++) v += ch[from + j] * (SINC[a + j] + (SINC[a + TAPS + j] - SINC[a + j]) * t);
      return v;
    }
    // Past the ends: a groove goes round, a song is silent.
    for (let j = 0; j < TAPS; j++) {
      const q = from + j;
      v += (q >= 0 && q < n ? ch[q] : this.once ? 0 : ch[((q % n) + n) % n]) * (SINC[a + j] + (SINC[a + TAPS + j] - SINC[a + j]) * t);
    }
    return v;
  }
  sound(ch, slip) {
    let p = slip - this.off;
    const l = this.loop;
    if (!l || p < l.a) return this.read(ch, p);
    p = l.a + ((p - l.a) % l.len);
    const w = p - (l.a + l.len - BLEND);
    // The last few milliseconds melt into what comes before the start, so no loop clicks.
    return w > 0 && !l.whole ? this.read(ch, p) * (1 - w / BLEND) + this.read(ch, p - l.len) * (w / BLEND) : this.read(ch, p);
  }
  process(_, [out]) {
    if (this.end) return false;
    if (!this.b) return true;
    let first = 0;
    if (this.at) {
      first = Math.round((this.at - currentTime) * sampleRate);
      if (first >= out[0].length) return true;
      this.at = 0; first = Math.max(0, first);
    }
    for (let i = first; i < out[0].length; i++) {
      this.motor += (this.want - this.motor) * 0.00012;
      if (Math.abs(this.want - this.motor) < 1e-6) this.motor = this.want;
      this.slip += this.motor;
      // At exactly normal speed, ease onto whole samples: from there on nothing is recalculated.
      if (this.motor === 1) { const f = this.slip - this.off - Math.round(this.slip - this.off); this.slip -= Math.max(-0.0002, Math.min(0.0002, f)); }
      if (this.hand) {
        this.aim = Math.abs(this.goal - this.aim) > Math.abs(this.step) ? this.aim + this.step : this.goal;
        const v = Math.max(-8, Math.min(8, (this.aim - this.pos) * 0.005));
        this.rate += (v - this.rate) * 0.03;
      } else this.rate = this.motor;
      if (this.jump) {
        this.fade -= 1 / 256;
        if (this.fade <= 0) {
          this.fade = 0; this.jump = false;
          if (this.next) { this.off = this.next.off; this.loop = this.next.loop; this.next = null; if (this.hand) this.goal = this.aim = this.slip; }
          this.pos = this.slip;
        }
      } else if (this.fade < 1) this.fade = Math.min(1, this.fade + 1 / 256);
      if (this.hand || this.jump) this.pos += this.rate; else this.pos = this.slip;
      this.g += (Math.min(1, Math.abs(this.rate) * 6) - this.g) * 0.01;
      if (this.g > 0.9999) this.g = 1;
      const g = this.fade * this.g;
      out[0][i] = this.sound(this.b[0], this.pos) * g;
      if (out[1]) out[1][i] = this.sound(this.b[1], this.pos) * g;
    }
    if (!this.quiet && ++this.k % 8 === 0) this.port.postMessage({ t: currentTime + 128 / sampleRate, slip: this.slip, pos: this.pos, rate: this.rate, motor: this.motor });
    return true;
  }
}
registerProcessor('deck', Deck);

class Tap extends AudioWorkletProcessor {
  constructor() {
    super(); this.on = false; this.n = 0; this.l = new Float32Array(2048); this.r = new Float32Array(2048);
    this.port.onmessage = ({ data }) => { this.on = data; this.n = 0; };
  }
  process([inp]) {
    if (!this.on) return true;
    if (inp[0]) { this.l.set(inp[0], this.n); this.r.set(inp[1] || inp[0], this.n); }
    else { this.l.fill(0, this.n, this.n + 128); this.r.fill(0, this.n, this.n + 128); }
    if (this.n === 0) this.t = currentFrame;
    this.n += 128;
    if (this.n === 2048) { const l = this.l.slice(), r = this.r.slice(); this.port.postMessage({ frame: this.t, l, r }, [l.buffer, r.buffer]); this.n = 0; }
    return true;
  }
}
registerProcessor('tap', Tap);
