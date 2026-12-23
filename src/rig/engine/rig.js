/*
  THE GUITAR PROCESSOR
  Runs beside the page, on the audio clock, so a busy screen never touches the
  sound. One guitar goes in, twelve pedals in any order, stereo comes out.
  Nothing is allocated while it plays. A new patch comes in within a few
  thousandths of a second, and echoes of the old one ring on.
*/
const TAU = Math.PI * 2, MOST = 128;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const gainOf = (dB) => 10 ** (dB / 20);
/** A tube, near enough: soft at first, flat in the end. */
const bend = (x) => (x > 3 ? 1 : x < -3 ? -1 : (x * (27 + x * x)) / (27 + 9 * x * x));

class Filter {
  constructor() { this.b0 = 1; this.b1 = this.b2 = this.a1 = this.a2 = this.z = this.y = 0; }
  clear() { this.z = this.y = 0; }
  /** low, high: cut. shelfl, shelfh, peak: dB. */
  set(kind, f, q, dB, sr) {
    const w = (TAU * clamp(f, 10, sr * 0.45)) / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = 10 ** (dB / 40); let b0, b1, b2, a0, a1, a2;
    if (kind === "low") { b1 = 1 - c; b0 = b2 = b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (kind === "high") { b1 = -1 - c; b0 = b2 = -b1 / 2; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (kind === "peak") { b0 = 1 + al * A; b1 = a1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; }
    else { const s = 2 * Math.sqrt(A) * al, m = kind === "shelfl" ? 1 : -1; b0 = A * (A + 1 - m * (A - 1) * c + s); b1 = m * 2 * A * (A - 1 - m * (A + 1) * c); b2 = A * (A + 1 - m * (A - 1) * c - s); a0 = A + 1 + m * (A - 1) * c + s; a1 = -m * 2 * (A - 1 + m * (A + 1) * c); a2 = A + 1 + m * (A - 1) * c - s; }
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
  }
  run(x, n) {
    const { b0, b1, b2, a1, a2 } = this; let { z, y } = this;
    for (let i = 0; i < n; i++) { const v = x[i], o = b0 * v + z; z = b1 * v - a1 * o + y; y = b2 * v - a2 * o; x[i] = o; }
    this.z = z; this.y = y;
  }
}
/** The same filter on the left and the right. */
class Pair { constructor() { this.l = new Filter(); this.r = new Filter(); } clear() { this.l.clear(); this.r.clear(); } set(...a) { this.l.set(...a); this.r.set(...a); } run(s, n) { this.l.run(s.l, n); if (s.wide) this.r.run(s.r, n); } }

/** Four times as fast on the inside, so distortion adds no notes that aren't there. */
const TAPS = 32, SINC = new Float64Array(TAPS); { let sum = 0; for (let i = 0; i < TAPS; i++) { const x = i - (TAPS - 1) / 2, c = 0.21, h = Math.sin(TAU * c * 0.5 * x) / (Math.PI * x), b = 0.42 - 0.5 * Math.cos((TAU * i) / (TAPS - 1)) + 0.08 * Math.cos((2 * TAU * i) / (TAPS - 1)); SINC[i] = h * b; sum += SINC[i]; } for (let i = 0; i < TAPS; i++) SINC[i] /= sum; }
class Fast {
  constructor() { this.h = new Float64Array(16); this.at = 0; this.d = new Float64Array(TAPS * 2); this.dt = 0; }
  clear() { this.h.fill(0); this.d.fill(0); }
  /** `this.tube(v)` is what happens to the sound. */
  shape(x, n) {
    const { h, d } = this; let { at, dt } = this;
    for (let i = 0; i < n; i++) {
      at = (at + 7) & 7; h[at] = h[at + 8] = x[i];
      for (let p = 0; p < 4; p++) { let v = 0; for (let k = 0, t = p; k < 8; k++, t += 4) v += SINC[t] * h[at + k]; dt = (dt + TAPS - 1) % TAPS; d[dt] = d[dt + TAPS] = this.tube(v * 4); }
      let o = 0; for (let k = 0; k < TAPS; k++) o += SINC[k] * d[dt + k]; x[i] = o;
    }
    this.at = at; this.dt = dt;
  }
}

/* ---------- the pedals. set() gets the numbers of the dials, run() the sound ---------- */
class Gate {
  constructor(sr) { this.sr = sr; this.g = 0; this.open = false; this.hold = 0; }
  clear() {}
  set([thresh, release]) { this.up = gainOf(thresh); this.down = this.up * 0.6; this.fall = Math.exp(-1 / ((release / 1000) * this.sr / 4)); this.rise = Math.exp(-1 / (0.0012 * this.sr)); }
  run(s, n, key) { let { g } = this; if (key > this.up) { this.open = true; this.hold = 0.04 * this.sr; } else if (key < this.down && (this.hold -= n) < 0) this.open = false; const to = this.open ? 1 : 0, c = to ? this.rise : this.fall; for (let i = 0; i < n; i++) { g = to + (g - to) * c; s.l[i] *= g; if (s.wide) s.r[i] *= g; } this.g = g; }
}
class Squeeze {
  constructor(sr) { this.sr = sr; this.e = 0; this.held = 0; }
  clear() { this.e = 0; }
  set([sustain, attack, level]) { this.th = -12 - sustain * 34; this.make = gainOf(level + sustain * 17); this.a = Math.exp(-1 / ((attack / 1000) * this.sr)); this.r = Math.exp(-1 / (0.14 * this.sr)); }
  run({ l }, n) { let { e } = this; for (let i = 0; i < n; i++) { const v = Math.abs(l[i]), c = v > e ? this.a : this.r; e = v + (e - v) * c; const over = 8.6859 * Math.log(e + 1e-9) - this.th; this.held = over > 0 ? over * 0.75 : 0; l[i] *= this.make * (over > 0 ? Math.exp(-this.held * 0.11513) : 1); } this.e = e; }
}
class Wah {
  constructor(sr) { this.sr = sr; this.p = 0.5; this.e = this.b1 = this.b2 = 0; }
  clear() { this.b1 = this.b2 = 0; }
  set([auto, pos, sense, sharp]) { this.auto = auto > 0.5; this.pos = pos; this.sense = 2 + sense * 40; this.k = 1 / (1.5 + sharp * 7); }
  run({ l }, n) {
    const { sr, k } = this; let { p, e, b1, b2 } = this; const at = Math.exp(-1 / (0.008 * sr)), re = Math.exp(-1 / (0.16 * sr)), slow = Math.exp(-1 / (0.012 * sr)); let g = 0, a1 = 0, a2 = 0;
    for (let i = 0; i < n; i++) {
      const v = Math.abs(l[i]); e = v + (e - v) * (v > e ? at : re); const to = this.auto ? clamp(this.pos * 0.5 + e * this.sense * 0.5, 0, 1) : this.pos; p = to + (p - to) * slow;
      if (!(i & 7)) { g = Math.tan((Math.PI * 340 * 6.6 ** p) / sr); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; }
      const x = l[i], v3 = x - b2, v1 = a1 * b1 + a2 * v3, v2 = b2 + a2 * b1 + g * a2 * v3; b1 = 2 * v1 - b1; b2 = 2 * v2 - b2; l[i] = v1 * k * 3.2 + v2 * 0.35 + x * 0.06;
    }
    this.p = p; this.e = e; this.b1 = b1; this.b2 = b2;
  }
}
/** Two readers that take turns, one fading in while the other fades out. */
class Shift {
  constructor(sr, long = 0.046) { this.n = 8192; this.b = new Float32Array(this.n); this.w = 0; this.ph = 0; this.len = long * sr; this.by = 1; }
  clear() { this.b.fill(0); }
  one(x) {
    const { b, n, len } = this; b[this.w] = x; this.ph += (1 - this.by) / len; this.ph -= Math.floor(this.ph); let o = 0;
    for (let j = 0; j < 2; j++) { const q = (this.ph + j * 0.5) % 1, r = this.w - 2 - q * len + n * 2, i = Math.floor(r), f = r - i, y = b[i % n] * (1 - f) + b[(i + 1) % n] * f; o += y * Math.sin(Math.PI * q) ** 2; }
    this.w = (this.w + 1) % n; return o;
  }
}
class Pitch { constructor(sr) { this.s = new Shift(sr); } clear() { this.s.clear(); } set([semi, wet, dry]) { this.s.by = 2 ** (Math.round(semi) / 12); this.wet = wet; this.dry = dry; } run({ l }, n) { for (let i = 0; i < n; i++) { const x = l[i]; l[i] = x * this.dry + this.s.one(x) * this.wet; } } }

const EVEN = bend(0.18);
class Drive extends Fast {
  constructor(sr) { super(); this.sr = sr; this.pre = new Filter(); this.mid = new Filter(); this.post = new Filter(); this.dc = new Filter(); this.type = 1; this.g = 1; this.out = 1; }
  clear() { super.clear(); this.pre.clear(); this.mid.clear(); this.post.clear(); this.dc.clear(); }
  set([type, gain, tone, level]) {
    const { sr } = this, t = (this.type = Math.round(type)), f = [2200, 750, 900, 700][t] * [6, 8, 9, 10][t] ** tone;
    this.g = gainOf([gain * 22, 8 + gain * 32, 16 + gain * 38, 26 + gain * 40][t]); this.out = gainOf(level + [-2 - gain * 8, -9 - gain * 5, -13 - gain * 4, -14 - gain * 2][t]);
    this.pre.set("high", [30, 240, 90, 45][t], 0.707, 0, sr); this.mid.set("peak", [900, 760, 1800, 520][t], 0.7, [0, 5, 3, -3][t], sr); this.post.set("low", f, 0.65, 0, sr); this.dc.set("high", 28, 0.707, 0, sr);
  }
  tube(v) { v *= this.g; const t = this.type; return t === 0 ? bend(v * 0.6) * 1.6 : t === 1 ? bend(v + 0.18) - EVEN : t === 2 ? (v > 0.9 ? 0.9 : v < -0.9 ? -0.9 : v - (v * v * v) * 0.2) : v > 0 ? bend(v * 1.6) : bend(v * 0.55) * 0.62; }
  run({ l }, n) { this.pre.run(l, n); this.mid.run(l, n); this.shape(l, n); this.dc.run(l, n); this.post.run(l, n); const { out } = this; for (let i = 0; i < n; i++) l[i] *= out; }
}
/*                 cut in   push    least  most   2nd   lean  dark   3rd   middle  power  even */
const AMPS = [
  { cut: 60, push: 2, low: 2, high: 26, two: 0.9, lean: 0.12, dark: 9000, three: 0, mid: 520, hard: 0.5, make: -9 },   // clean
  { cut: 90, push: 3, low: 8, high: 34, two: 1.6, lean: 0.22, dark: 7500, three: 0, mid: 650, hard: 0.8, make: -15.8 },   // crunch
  { cut: 150, push: 4, low: 14, high: 40, two: 2.6, lean: 0.25, dark: 6800, three: 1.6, mid: 720, hard: 0.9, make: -18 },   // lead
  { cut: 210, push: 6, low: 20, high: 48, two: 4, lean: 0.18, dark: 7000, three: 2.6, mid: 560, hard: 0.7, make: -20 },   // high gain
  { cut: 32, push: -2, low: 0, high: 26, two: 1.1, lean: 0.2, dark: 5200, three: 0, mid: 380, hard: 0.6, make: -6.6 },   // bass
];
class Amp extends Fast {
  constructor(sr) { super(); this.sr = sr; this.pre = new Filter(); this.lift = new Filter(); this.dc = new Filter(); this.tone = [new Filter(), new Filter(), new Filter(), new Filter()]; this.c1 = this.c2 = this.d1 = this.d2 = 0; this.m = AMPS[0]; this.g = 1; this.vol = 1; }
  clear() { super.clear(); this.pre.clear(); this.lift.clear(); this.dc.clear(); this.tone.forEach((t) => t.clear()); this.c1 = this.c2 = this.d1 = this.d2 = 0; }
  set([model, gain, bass, mid, treble, presence, volume]) {
    const m = (this.m = AMPS[clamp(Math.round(model), 0, AMPS.length - 1)]), { sr } = this, fast = sr * 4; this.e1 = bend(m.lean); this.e2 = bend(m.lean * 0.7);
    this.g = gainOf(m.low + (m.high - m.low) * gain); this.vol = gainOf(volume + m.make + [6 - gain * 14, 3.5 - gain * 7, 0, 0, 8 - gain * 18][AMPS.indexOf(m)]);
    this.pre.set("high", m.cut, 0.707, 0, sr); this.lift.set("shelfh", 1400, 0.6, m.push, sr); this.dc.set("high", 40, 0.707, 0, sr);
    this.hp = Math.exp((-TAU * (m.cut * 0.6)) / fast); this.lp = 1 - Math.exp((-TAU * m.dark) / fast);
    this.tone[0].set("shelfl", 130, 0.7, (bass - 0.5) * 22, sr); this.tone[1].set("peak", m.mid, 0.65, (mid - 0.5) * 20 - 1.5, sr); this.tone[2].set("shelfh", 2100, 0.65, (treble - 0.5) * 20, sr); this.tone[3].set("shelfh", 4200, 0.7, presence * 9 - 2, sr);
  }
  tube(v) {
    const { m, hp, lp } = this; let y = bend(v * this.g + m.lean) - this.e1;
    this.c1 += (1 - hp) * (y - this.c1); y -= this.c1; this.d1 += lp * (y - this.d1); y = bend(this.d1 * m.two * 1.4 - m.lean * 0.7) + this.e2;
    if (m.three) { this.c2 += (1 - hp) * (y - this.c2); y = bend((y - this.c2) * m.three); }
    this.d2 += lp * (y - this.d2); return this.d2;
  }
  run({ l }, n) { this.pre.run(l, n); this.lift.run(l, n); this.shape(l, n); this.dc.run(l, n); for (const t of this.tone) t.run(l, n); const { vol, m } = this; for (let i = 0; i < n; i++) l[i] = (bend(l[i] * m.hard) / m.hard) * vol; }
}
/** What a speaker in a box with a microphone in front of it lets through. */
const CABS = [
  { low: 95, q: 1.1, body: [150, 3], dip: [420, -3.5], bite: [2900, 5], top: 5200 },   // open, one 12 inch
  { low: 82, q: 1, body: [125, 3.5], dip: [480, -3], bite: [2500, 4.5], top: 4900 },   // combo, two 12 inch
  { low: 72, q: 1.2, body: [108, 5], dip: [390, -4], bite: [3300, 5.5], top: 5000 },   // stack, four 12 inch
  { low: 42, q: 0.9, body: [90, 3.5], dip: [500, -3], bite: [1900, 3], top: 4000 },   // bass, four 10 inch
  { low: 70, q: 0.7, body: [190, 4], dip: [900, -3.5], bite: [5200, 4], top: 12000 },   // the body of an acoustic guitar
];
class Cab {
  constructor(sr) { this.sr = sr; this.f = Array.from({ length: 8 }, () => new Pair()); this.b = [new Float32Array(256), new Float32Array(256)]; this.w = 0; this.own = null; this.type = -1; this.ring = [new Float32Array(4096), new Float32Array(4096)]; this.rw = 0; }
  clear() { this.f.forEach((f) => f.clear()); this.b.forEach((b) => b.fill(0)); this.ring.forEach((b) => b.fill(0)); }
  set([type, mic, low, high]) {
    const { sr, f } = this, t = Math.round(type), c = CABS[t] ?? CABS[0]; this.type = t; this.mine = t >= CABS.length; const far = 2 ** ((mic - 0.5) * 0.9);
    f[0].set("high", c.low, c.q, 0, sr); f[1].set("peak", c.body[0], 1, c.body[1], sr); f[2].set("peak", c.dip[0], 0.9, c.dip[1], sr); f[3].set("peak", c.bite[0] * far, 1.1, c.bite[1] + (mic - 0.5) * 6, sr); f[4].set("low", c.top * far, 0.62, 0, sr); f[5].set("low", c.top * far * 1.08, 1.25, 0, sr);
    f[6].set("high", low, 0.707, 0, sr); f[7].set("low", high, 0.707, 0, sr); this.mic = mic;
  }
  run(s, n) {
    if (this.mine && this.own) { const { own } = this, N = own.length; let w = 0; for (const [c, x] of [[0, s.l], [1, s.r]]) { if (c && !s.wide) break; const r = this.ring[c]; w = this.rw; for (let i = 0; i < n; i++) { w = (w + 2047) & 2047; r[w] = r[w + 2048] = x[i]; let o = 0; for (let k = 0; k < N; k++) o += own[k] * r[w + k]; x[i] = o; } } this.rw = w; }
    else {
      for (let j = 0; j < 6; j++) this.f[j].run(s, n);
      // The first reflections off the box and the floor.
      let w = this.w; for (const [c, x] of [[0, s.l], [1, s.r]]) { if (c && !s.wide) break; const b = this.b[c]; w = this.w; for (let i = 0; i < n; i++) { const v = x[i]; b[w] = v; x[i] = v + 0.2 * b[(w + 239) & 255] - 0.13 * b[(w + 213) & 255] + 0.08 * b[(w + 143) & 255]; w = (w + 1) & 255; } } this.w = w;
    }
    this.f[6].run(s, n); this.f[7].run(s, n);
  }
}
class Tone { constructor(sr) { this.sr = sr; this.f = Array.from({ length: 4 }, () => new Pair()); this.g = 1; } clear() { this.f.forEach((f) => f.clear()); } set([low, lowMid, highMid, high, level]) { const { sr, f } = this; f[0].set("shelfl", 110, 0.7, low, sr); f[1].set("peak", 400, 0.8, lowMid, sr); f[2].set("peak", 1700, 0.8, highMid, sr); f[3].set("shelfh", 4800, 0.7, high, sr); this.g = gainOf(level); } run(s, n) { for (const f of this.f) f.run(s, n); for (let i = 0; i < n; i++) { s.l[i] *= this.g; if (s.wide) s.r[i] *= this.g; } } }

/** Chorus, flanger, phaser, tremolo, vibrato, rotary. */
class Move {
  constructor(sr) { this.sr = sr; this.b = [new Float32Array(4096), new Float32Array(4096)]; this.w = 0; this.ph = 0; this.fb = [0, 0]; this.ap = [new Float64Array(12), new Float64Array(12)]; this.dp = 0; this.wet = 0; }
  clear() { this.b.forEach((b) => b.fill(0)); this.ap.forEach((a) => a.fill(0)); this.fb = [0, 0]; }
  set([type, rate, depth, mix]) { this.type = Math.round(type); this.rate = rate; this.depth = depth; this.mix = mix; }
  read(b, at) { const r = this.w - at + 8192, i = Math.floor(r), f = r - i; return b[i & 4095] * (1 - f) + b[(i + 1) & 4095] * f; }
  run(s, n) {
    if (!s.wide) { s.r.set(n === s.l.length ? s.l : s.l.subarray(0, n)); s.wide = true; } const { sr, type: t, b, fb, ap } = this, ms = sr / 1000, inc = this.rate / sr, ease = 1 - Math.exp(-1 / (0.02 * sr));
    for (let i = 0; i < n; i++) {
      this.ph += inc; if (this.ph >= 1) this.ph -= 1; this.dp += ease * (this.depth - this.dp); this.wet += ease * (this.mix - this.wet); const d = this.dp, m = this.wet, L = s.l[i], R = s.r[i];
      for (let c = 0; c < 2; c++) {
        const x = c ? R : L, q = Math.sin(TAU * (this.ph + (c ? (t === 5 ? 0.5 : 0.25) : 0))); let y;
        if (t === 0) { b[c][this.w] = x; y = x * (1 - m * 0.3) + m * 0.85 * (this.read(b[c], (11 + 4.5 * d * q) * ms) * 0.7 + this.read(b[c], (17 - 3.2 * d * q) * ms) * 0.5); }
        else if (t === 1) { const v = this.read(b[c], (0.7 + 3.6 * d * (0.5 + 0.5 * q)) * ms); b[c][this.w] = x + v * 0.62; y = x * (1 - m * 0.4) + v * m * 0.8; }
        else if (t === 2) { const f = 260 * 9 ** (d * (0.5 + 0.5 * q)), k = (Math.tan((Math.PI * f) / sr) - 1) / (Math.tan((Math.PI * f) / sr) + 1), a = ap[c]; let v = x + fb[c] * 0.45; for (let j = 0; j < 6; j++) { const o = k * v + a[j * 2] - k * a[j * 2 + 1]; a[j * 2] = v; a[j * 2 + 1] = o; v = o; } fb[c] = v; y = x * (1 - m * 0.5) + v * m * 0.5; }
        else if (t === 3) { const v = Math.sin(TAU * this.ph); y = x * (1 - m * d * (0.5 + 0.5 * bend(v * 2.2))); }
        else if (t === 4) { b[c][this.w] = x; y = x * (1 - m) + this.read(b[c], (6 + 3.4 * d * Math.sin(TAU * this.ph)) * ms) * m; }
        else { b[c][this.w] = x; y = x * (1 - m) + m * this.read(b[c], (4 + 1.3 * d * q) * ms) * (1 - 0.38 * d * (0.5 + 0.5 * q)); }
        if (c) s.r[i] = y; else s.l[i] = y;
      }
      this.w = (this.w + 1) & 4095;
    }
  }
}

/* ---------- echoes and rooms: what goes in and what rings out are apart, so a new patch cuts nothing off ---------- */
class Echo {
  constructor(sr) { this.sr = sr; this.n = Math.ceil(sr * 2.1); this.l = new Float32Array(this.n); this.r = new Float32Array(this.n); this.w = 0; this.a = this.b = 0.4 * sr; this.x = 1; this.lp = [0, 0]; this.hp = [0, 0]; this.ph = 0; this.quiet = 1e9; this.dry = 1; this.type = 0; this.fb = 0; this.wet = 0; this.c = 1; }
  clear() { this.l.fill(0); this.r.fill(0); this.lp = [0, 0]; this.hp = [0, 0]; this.quiet = 1e9; }
  set([type, ms, repeats, tone, mix]) { this.type = Math.round(type); const to = clamp((ms / 1000) * this.sr, 32, this.n - 64); if (Math.abs(to - this.b) > 1) { this.a = this.x < 1 ? this.a : this.b; this.b = to; this.x = 0; } this.fb = repeats; this.c = 1 - Math.exp((-TAU * (900 * 14 ** tone)) / this.sr); this.wet = Math.min(1, mix * 2); this.dry = Math.min(1, 2 - mix * 2); }
  get(b, at) { let r = this.w - at; if (r < 0) r += this.n; const i = Math.floor(r), f = r - i; return b[i] * (1 - f) + b[i + 1 === this.n ? 0 : i + 1] * f; }
  /** x: what goes in. o: gets what comes out. */
  run(xl, xr, ol, or, n) {
    const { n: N, l, r, type: t } = this, step = 1 / (0.045 * this.sr); let top = 0;
    for (let i = 0; i < n; i++) {
      if (this.x < 1) this.x = Math.min(1, this.x + step); let move = 0; if (t === 1) { this.ph += 0.7 / this.sr; if (this.ph > 1) this.ph -= 1; move = (Math.sin(TAU * this.ph) + 0.4 * Math.sin(TAU * 7 * this.ph)) * 0.00028 * this.sr; }
      let a = this.get(l, this.b + move), b = this.get(r, this.b + move); if (this.x < 1) { a = a * this.x + this.get(l, this.a + move) * (1 - this.x); b = b * this.x + this.get(r, this.a + move) * (1 - this.x); }
      this.lp[0] += this.c * (a - this.lp[0]); this.lp[1] += this.c * (b - this.lp[1]); this.hp[0] += 0.012 * (this.lp[0] - this.hp[0]); this.hp[1] += 0.012 * (this.lp[1] - this.hp[1]); a = this.lp[0] - this.hp[0]; b = this.lp[1] - this.hp[1]; if (t === 1) { a = bend(a * 1.15); b = bend(b * 1.15); }
      if (t === 2) { l[this.w] = (xl[i] + xr[i]) * 0.5 + b * this.fb; r[this.w] = a * (this.fb > 0.02 ? 1 : 0); } else { l[this.w] = xl[i] + a * this.fb; r[this.w] = xr[i] + b * this.fb; }
      if (++this.w === N) this.w = 0; ol[i] += a * this.wet; or[i] += b * this.wet; const q = Math.max(Math.abs(a), Math.abs(b), Math.abs(xl[i])); if (q > top) top = q;
    }
    this.quiet = top > 3e-5 ? 0 : this.quiet + n;
  }
  get done() { return this.quiet > this.n; }
}
const LINES = [1117, 1361, 1553, 1789, 2053, 2309, 2621, 2971];
class Room {
  constructor(sr) { this.sr = sr; this.k = sr / 48000; this.b = LINES.map((n) => new Float32Array(Math.ceil(n * this.k * 2.3) + 64)); this.w = new Int32Array(8); this.len = new Float64Array(8); this.g = new Float64Array(8); this.lp = new Float64Array(8); this.o = new Float64Array(8); this.pre = new Float32Array(Math.ceil(sr * 0.21)); this.pw = 0; this.pd = 0; this.ap = [227, 347, 113, 461].map((n) => ({ b: new Float32Array(Math.round(n * this.k)), w: 0 })); this.ph = 0; this.hp = 0; this.up = new Shift(sr, 0.09); this.up.by = 2; this.sh = 0; this.uh = 0; this.quiet = 1e9; this.dry = 1; this.wet = 0; this.c = 1; this.type = 0; }
  clear() { this.b.forEach((b) => b.fill(0)); this.lp.fill(0); this.pre.fill(0); this.ap.forEach((a) => a.b.fill(0)); this.up.clear(); this.quiet = 1e9; this.hp = this.uh = 0; }
  set([type, decay, tone, before, mix]) {
    const t = (this.type = Math.round(type)), size = [0.55, 1.1, 2.1, 0.42, 1.9][t]; for (let i = 0; i < 8; i++) { this.len[i] = Math.floor(LINES[i] * this.k * size); this.g[i] = 10 ** ((-3 * this.len[i]) / (decay * this.sr)); }
    this.sh = t === 4 ? 0.8 * (1 - Math.max(...this.g)) : 0; this.c = 1 - Math.exp((-TAU * (1300 * 8 ** tone)) / this.sr); this.pd = Math.floor(clamp((before / 1000) * this.sr, 1, this.pre.length - 2)); this.wet = Math.min(1, mix * 2) * [0.62, 0.55, 0.6, 0.6, 0.6][t]; this.dry = Math.min(1, 2 - mix * 2);
  }
  run(xl, xr, ol, or, n) {
    const { b, w, len, g, lp, o, pre, ap, type } = this, P = pre.length; let top = 0;
    for (let i = 0; i < n; i++) {
      pre[this.pw] = (xl[i] + xr[i]) * 0.5; let x = pre[(this.pw - this.pd + P) % P]; if (++this.pw === P) this.pw = 0; this.hp += 0.02 * (x - this.hp); x -= this.hp;
      for (let a = 0; a < 4; a++) { const q = ap[a], z = q.b[q.w], v = x - 0.62 * z; q.b[q.w] = v; if (++q.w === q.b.length) q.w = 0; x = z + 0.62 * v; }
      this.ph += 0.55 / this.sr; if (this.ph > 1) this.ph -= 1; const sway = 1 + Math.sin(TAU * this.ph); let sum = 0;
      for (let j = 0; j < 8; j++) { const q = b[j], N = q.length, at = len[j] - (j & 1 ? sway * 5 : 0); let r = w[j] - at; if (r < 0) r += N; const f = Math.floor(r), e = r - f, v = q[f] * (1 - e) + q[f + 1 === N ? 0 : f + 1] * e; lp[j] += this.c * (v - lp[j]); o[j] = lp[j] * g[j]; sum += o[j]; }
      sum *= 0.25; let high = 0; if (type === 4) { const v = o[0] + o[3] - o[5]; this.uh += 0.03 * (v - this.uh); high = this.up.one(v - this.uh) * this.sh; }
      for (let j = 0; j < 8; j++) { b[j][w[j]] = x * (j & 1 ? -0.5 : 0.5) + o[j] - sum + high * (j & 1 ? -0.5 : 0.5) + 1e-20; if (++w[j] === b[j].length) w[j] = 0; }
      const L = (o[0] - o[2] + o[4] - o[6]) * this.wet, R = (o[1] - o[3] + o[5] - o[7]) * this.wet; ol[i] += L; or[i] += R; const q = Math.max(Math.abs(L), Math.abs(R), Math.abs(x)); if (q > top) top = q;
    }
    this.quiet = top > 3e-5 ? 0 : this.quiet + n;
  }
  get done() { return this.quiet > this.sr * 0.3; }
}
/** Two of the same. The new patch gets the free one, and the other rings out. */
class Tail {
  constructor(make) { this.two = [make(), make()]; this.now = 0; this.send = 0; this.on = false; this.last = ""; }
  get it() { return this.two[this.now]; }
  set(v, fresh) { const key = v.join(); if (key === this.last) return; if (fresh && this.last) { this.now ^= 1; this.it.clear(); } this.last = key; this.it.set(v); }
  clear() { this.two.forEach((t) => t.clear()); }
}

/** Every pedal there is, in the order they usually stand. */
export const KINDS = ["gate", "comp", "wah", "pitch", "drive", "drive2", "amp", "cab", "eq", "mod", "delay", "reverb"];
const MAKE = { gate: Gate, comp: Squeeze, wah: Wah, pitch: Pitch, drive: Drive, drive2: Drive, amp: Amp, cab: Cab, eq: Tone, mod: Move }, WIDE = new Set(["gate", "cab", "eq", "mod"]);

export class Rig {
  constructor(sr) {
    this.sr = sr; this.box = Object.fromEntries(Object.entries(MAKE).map(([k, C]) => [k, new C(sr)])); this.tails = { delay: new Tail(() => new Echo(sr)), reverb: new Tail(() => new Room(sr)) };
    this.order = []; this.on = {}; this.mixOf = Object.fromEntries(Object.keys(MAKE).map((k) => [k, 0])); this.next = null; this.dip = 1; this.falling = false;
    const mk = () => new Float32Array(MOST); this.s = { l: mk(), r: mk(), wide: false }; this.d = { l: mk(), r: mk() }; this.o = { l: mk(), r: mk() }; this.zero = mk(); this.dips = mk();
    this.level = this.lv = 1; this.pedal = this.pv = 1; this.master = this.mv = 1; this.gain = 1; this.quiet = false; this.qv = 1; this.key = 0; this.lim = 1; this.keyFall = Math.exp(-1 / (0.03 * sr)); this.top = 0;
  }
  /** One dial, or a pedal pressed. No gap, nothing starts again. */
  turn(kind, v) { if (this.next) { this.next.knobs = { ...this.next.knobs, [kind]: v }; return; } const t = this.tails[kind]; if (t) t.set(v, false); else this.box[kind]?.set(v); }
  press(kind, on) { if (this.next) { this.next.on = { ...this.next.on, [kind]: on }; return; } this.on[kind] = on; }
  move(order) { if (this.next) { this.next.order = order; return; } this.load({ order, on: { ...this.on }, knobs: {}, level: this.level }); }
  /** A whole patch: {order, on, knobs, level}. */
  load(p) { this.next = p; if (!this.order.length) this.swap(); }
  swap() {
    const p = this.next; this.next = null; for (const k of KINDS) { const v = p.knobs[k], t = this.tails[k]; if (t) { const on = !!p.on[k] && p.order.includes(k); if (v && on) t.set(v, true); this.on[k] = on; } else { const was = this.mixOf[k]; if (v) this.box[k].set(v); this.on[k] = !!p.on[k] && p.order.includes(k); this.mixOf[k] = this.on[k] ? 1 : 0; if (this.on[k] && !was) this.box[k].clear(); } }
    this.order = p.order.filter((k) => KINDS.includes(k)); this.level = p.level;
  }
  /** x: the guitar. l, r: get what comes out. */
  run(x, l, r, n) {
    const { s, d, o, sr } = this; let key = this.key, top = 0; for (let i = 0; i < n; i++) { const v = x[i] * this.gain, a = Math.abs(v); s.l[i] = v; key = a > key ? a : key * this.keyFall; if (a > top) top = a; } this.key = key; this.top = top; s.wide = false;
    // The old patch fades away in 3 ms, the new one is there 5 ms later. Echoes don't take part.
    if (this.next && this.dip <= 0) this.swap(); const to = this.next ? 0 : 1, by = (to ? 1 / 0.005 : -1 / 0.003) / sr; let q = this.dip; for (let i = 0; i < n; i++) { q = clamp(q + by, 0, 1); this.dips[i] = q; } this.dip = q;
    let faded = false; const fade = () => { if (faded) return; faded = true; if (this.dips[0] < 1 || q < 1) for (let i = 0; i < n; i++) { s.l[i] *= this.dips[i]; if (s.wide) s.r[i] *= this.dips[i]; } };
    for (const k of this.order) {
      if (this.tails[k]) { fade(); this.ring(k, n); continue; }
      const goal = this.on[k] ? 1 : 0; let m = this.mixOf[k]; if (!goal && m <= 0) continue; if (goal && m <= 0) this.box[k].clear();
      if (s.wide && !WIDE.has(k)) { for (let i = 0; i < n; i++) s.l[i] = (s.l[i] + s.r[i]) * 0.5; s.wide = false; }
      if (m === goal) { this.box[k].run(s, n, key); continue; }
      for (let i = 0; i < n; i++) { d.l[i] = s.l[i]; d.r[i] = s.wide ? s.r[i] : s.l[i]; } this.box[k].run(s, n, key); const step = (goal ? 1 : -1) / (0.008 * sr);
      for (let i = 0; i < n; i++) { m = clamp(m + step, 0, 1); s.l[i] = s.l[i] * m + d.l[i] * (1 - m); if (s.wide) s.r[i] = s.r[i] * m + d.r[i] * (1 - m); } this.mixOf[k] = m;
    }
    fade(); for (const k in this.tails) if (!this.order.includes(k)) this.ring(k, n);
    if (!s.wide) for (let i = 0; i < n; i++) s.r[i] = s.l[i];
    // Loudness, silence for tuning, and a ceiling nothing gets through.
    const ease = 1 - Math.exp(-1 / (0.012 * sr)), back = 1 - Math.exp(-1 / (0.09 * sr)); let out = 0;
    for (let i = 0; i < n; i++) {
      this.lv += ease * (this.level - this.lv); this.pv += ease * (this.pedal - this.pv); this.mv += ease * (this.master - this.mv); this.qv += ease * ((this.quiet ? 0 : 1) - this.qv);
      const g = this.lv * this.pv * this.mv * this.qv; let a = s.l[i] * g, b = s.r[i] * g; const p = Math.max(Math.abs(a), Math.abs(b)), want = p > 0.85 ? 0.85 / p : 1; this.lim = want < this.lim ? this.lim + 0.35 * (want - this.lim) : this.lim + back * (want - this.lim);
      a *= this.lim; b *= this.lim; a = a > 0.85 ? 0.85 + 0.12 * bend((a - 0.85) * 4) : a < -0.85 ? -0.85 + 0.12 * bend((a + 0.85) * 4) : a; b = b > 0.85 ? 0.85 + 0.12 * bend((b - 0.85) * 4) : b < -0.85 ? -0.85 + 0.12 * bend((b + 0.85) * 4) : b;
      if (!(a > -1 && a < 1)) a = 0; if (!(b > -1 && b < 1)) b = 0; l[i] = a; r[i] = b; const t = Math.max(Math.abs(a), Math.abs(b)); if (t > out) out = t;
    }
    this.out = out; if (!Number.isFinite(s.l[0] + s.r[n - 1])) this.heal();
  }
  /** Something went wrong with the numbers. Begin again rather than stay silent on a stage. */
  heal() { for (const k in this.box) this.box[k].clear(); this.tails.delay.clear(); this.tails.reverb.clear(); this.lim = 1; }
  ring(k, n) {
    const t = this.tails[k], { s, d, o } = this, on = this.on[k] && this.order.includes(k), was = t.send, old = t.two[t.now ^ 1], it = t.it; if (!on && was <= 0 && it.done && old.done) return;
    if (!s.wide) { for (let i = 0; i < n; i++) s.r[i] = s.l[i]; s.wide = true; } const step = (on ? 1 : -1) / (0.012 * this.sr); let m = was, dry = 1;
    o.l.fill(0, 0, n); o.r.fill(0, 0, n);
    for (let i = 0; i < n; i++) { m = clamp(m + step, 0, 1); d.l[i] = s.l[i] * m; d.r[i] = s.r[i] * m; dry = 1 + (it.dry - 1) * m; s.l[i] *= dry; s.r[i] *= dry; } t.send = m;
    if (on || m > 0 || !it.done) it.run(d.l, d.r, o.l, o.r, n); if (!old.done) old.run(this.zero, this.zero, o.l, o.r, n);
    for (let i = 0; i < n; i++) { s.l[i] += o.l[i]; s.r[i] += o.r[i]; }
  }
}

/* ---------- on the audio clock ---------- */
if (typeof registerProcessor === "function") registerProcessor("rig", class extends AudioWorkletProcessor {
  constructor() {
    super(); const g = globalThis.sampleRate; this.rig = new Rig(g); this.x = new Float32Array(MOST); this.pick = 0; this.riff = null; this.at = 0; this.fill = 0; this.tops = [0, 0]; this.outs = 0; this.live = true;
    this.port.onmessage = ({ data: m }) => {
      const { rig } = this; if (m.load) rig.load(m.load); if (m.turn) rig.turn(m.turn[0], m.turn[1]); if (m.press) rig.press(m.press[0], m.press[1]); if (m.move) rig.move(m.move);
      if ("level" in m) rig.level = m.level; if ("pedal" in m) rig.pedal = m.pedal; if ("master" in m) rig.master = m.master; if ("gain" in m) rig.gain = m.gain; if ("quiet" in m) rig.quiet = m.quiet; if ("pick" in m) this.pick = m.pick; if ("riff" in m) { this.riff = m.riff; this.at = 0; } if ("cab" in m) rig.box.cab.own = m.cab; if (m.end) this.live = false;
    };
  }
  process([input], [out]) {
    const { x, rig, riff } = this, l = out[0], r = out[1] ?? l, n = l.length, a = input[0], b = input[1];
    if (riff) for (let i = 0; i < n; i++) { x[i] = riff[this.at]; if (++this.at === riff.length) this.at = 0; }
    else { const p = this.pick; for (let i = 0; i < n; i++) x[i] = a ? (p < 0 ? (a[i] + (b ?? a)[i]) * 0.5 : (input[p] ?? a)[i]) : 0; }
    if (a) for (let c = 0; c < 2; c++) { const y = input[c]; if (y) for (let i = 0; i < n; i++) { const v = Math.abs(y[i]); if (v > this.tops[c]) this.tops[c] = v; } }
    if (riff) this.tops[0] = Math.max(this.tops[0], rig.top);
    rig.run(x, l, r, n); if (rig.out > this.outs) this.outs = rig.out; this.fill += n;
    if (this.fill >= 1024) { this.port.postMessage({ in: this.tops, out: this.outs, open: rig.box.gate.open || !rig.on.gate, held: rig.on.comp ? rig.box.comp.held : 0 }); this.tops = [0, 0]; this.outs = 0; this.fill = 0; }
    return this.live;
  }
});
