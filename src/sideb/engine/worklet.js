/* Runs on the audio thread. Served as a file of its own, so the page can forbid scripts from anywhere else. */
class Deck extends AudioWorkletProcessor {
  constructor() {
    super();
    this.b = null; this.pos = 0; this.slip = 0; this.rate = 0; this.motor = 0; this.want = 0; this.at = 0; this.end = false;
    this.hand = false; this.goal = 0; this.aim = 0; this.step = 0; this.fade = 1; this.jump = false; this.k = 0; this.g = 0;
    this.port.onmessage = ({ data: m }) => {
      if (m.buf) { this.b = m.buf; this.pos = this.slip = m.from || 0; }
      if ('at' in m) this.at = m.at;
      if ('motor' in m) this.want = m.motor;
      if ('now' in m) { this.motor = this.want = this.rate = m.now; this.g = 1; }
      if ('move' in m) { this.goal += m.move; this.step = (this.goal - this.aim) / (sampleRate * 0.018); }
      if (m.grab) { this.hand = true; this.goal = this.aim = this.pos; this.step = 0; }
      if (m.drop) { this.hand = false; this.jump = true; }
      if (m.end) this.end = true;
    };
  }
  read(ch, p) {
    const n = ch.length, i = Math.floor(p), f = p - i, at = j => ch[((j % n) + n) % n];
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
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
      this.slip += this.motor;
      let v = this.motor;
      if (this.hand) {
        this.aim = Math.abs(this.goal - this.aim) > Math.abs(this.step) ? this.aim + this.step : this.goal;
        v = Math.max(-8, Math.min(8, (this.aim - this.pos) * 0.005));
        this.rate += (v - this.rate) * 0.03;
      } else this.rate = v;
      if (this.jump) {
        this.fade -= 1 / 256;
        if (this.fade <= 0) { this.fade = 0; this.pos = this.slip; this.jump = false; }
      } else if (this.fade < 1) this.fade = Math.min(1, this.fade + 1 / 256);
      this.pos += this.rate;
      this.g += (Math.min(1, Math.abs(this.rate) * 6) - this.g) * 0.01;
      const g = this.fade * this.g;
      out[0][i] = this.read(this.b[0], this.pos) * g;
      if (out[1]) out[1][i] = this.read(this.b[1], this.pos) * g;
    }
    if (++this.k % 8 === 0) this.port.postMessage({ t: currentTime + 128 / sampleRate, slip: this.slip, pos: this.pos, rate: this.rate, motor: this.motor });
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
    if (this.n === 2048) { this.port.postMessage({ frame: this.t, l: this.l.slice(), r: this.r.slice() }); this.n = 0; }
    return true;
  }
}
registerProcessor('tap', Tap);
