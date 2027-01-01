/*
  THE TUNE
  Sixteen bars written for this shop and played by oscillators: an electric
  piano, a bass, brushed drums, and a bamboo flute on five notes, the way a dhun
  is played. No recording is used. It is worked out once, after someone presses
  play, into a loop that can then be slowed down and scratched like a record.
*/
const BPM = 88, BEAT = 60 / BPM, BAR = BEAT * 4, BARS = 16, RATE = 32000, SWING = 0.16;
export const LONG = BAR * BARS;
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
/** A sixteenth in a bar. Every second one comes a little late. */
const when = (bar: number, step: number) => bar * BAR + (step * BEAT) / 4 + (step % 2 ? (SWING * BEAT) / 4 : 0);

// Gmaj9, F#m7, Bm9, A6sus, then the same with a way home.
const CHORDS: { root: number; notes: number[] }[] = [
  { root: 43, notes: [59, 62, 66, 69] }, { root: 42, notes: [57, 61, 64, 69] }, { root: 47, notes: [57, 61, 62, 66] }, { root: 45, notes: [57, 59, 62, 66] },
  { root: 43, notes: [59, 62, 66, 69] }, { root: 42, notes: [57, 61, 64, 69] }, { root: 40, notes: [55, 59, 62, 66] }, { root: 45, notes: [55, 59, 61, 64] },
];
/** bar, sixteenth, length in sixteenths, note, and the note it slides in from. D, E, F sharp, A and B only. */
const FLUTE: [number, number, number, number, number?][] = [
  [4, 0, 6, 81, 78], [4, 6, 2, 78], [4, 8, 7, 76], [5, 0, 3, 74], [5, 3, 3, 76], [5, 6, 9, 78, 76],
  [6, 2, 3, 81], [6, 5, 3, 83, 81], [6, 8, 7, 81], [7, 0, 4, 78], [7, 4, 4, 76], [7, 8, 8, 74, 76],
  [8, 0, 6, 74], [8, 6, 2, 76], [8, 8, 8, 78, 74], [9, 2, 6, 81, 78], [9, 8, 7, 78], [10, 0, 3, 76], [10, 3, 3, 78], [10, 6, 10, 74, 76], [11, 4, 4, 71], [11, 8, 8, 74, 71],
  [12, 0, 4, 86, 83], [12, 4, 4, 83], [12, 8, 8, 81, 83], [13, 0, 3, 78], [13, 3, 3, 81], [13, 6, 9, 83, 81],
  [14, 0, 4, 81], [14, 4, 4, 78], [14, 8, 4, 76], [14, 12, 4, 78], [15, 0, 12, 74, 76],
];

/** Two bars, and what is still ringing after them. */
const PIECE = 2, TAIL = 2.2;
async function piece(first: number): Promise<AudioBuffer> {
  const c = new OfflineAudioContext(2, Math.ceil((BAR * PIECE + TAIL) * RATE), RATE), at = (bar: number, step: number) => when(bar - first, step);
  let seed = 7 + first; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const noise = c.createBuffer(1, RATE * 2, RATE), nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = rnd();

  const out = c.createGain(); out.connect(c.destination);
  const room = c.createConvolver(), send = c.createGain(), ir = c.createBuffer(2, RATE * 1.5, RATE);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let low = 0; for (let i = 0; i < d.length; i++) { low += (rnd() - low) * 0.34; d[i] = low * (1 - i / d.length) ** 2.6; } }
  room.buffer = ir; send.gain.value = 0.5; send.connect(room).connect(out);

  const gain = (to: AudioNode | AudioParam, v = 0) => { const g = c.createGain(); g.gain.value = v; g.connect(to as AudioNode); return g; };
  const osc = (f: number, type: OscillatorType, to: AudioNode | AudioParam, t: number, end: number) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to as AudioNode); o.start(t); o.stop(end); return o; };
  const hiss = (to: AudioNode, t: number, end: number) => { const s = c.createBufferSource(); s.buffer = noise; s.loop = true; s.connect(to); s.start(t, Math.abs(rnd())); s.stop(end); };
  const pan = (to: AudioNode, v: number) => { const p = c.createStereoPanner(); p.pan.value = v; p.connect(to); return p; };

  /** Electric piano: a sine bent by another of the same pitch, and a bell that is gone at once. */
  const keys = (n: number, t: number, len: number, loud: number, side: number) => {
    const f = hz(n), end = t + len + 0.5, g = gain(pan(out, side)), e = gain(send, 0.32);
    g.connect(e); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.006); g.gain.setTargetAtTime(loud * 0.35, t + 0.01, 0.5); g.gain.setTargetAtTime(0, t + len, 0.12);
    const o = osc(f, "sine", g, t, end), bend = gain(o.frequency);
    bend.gain.setValueAtTime(f * 1.5, t); bend.gain.setTargetAtTime(f * 0.25, t, 0.28); osc(f, "sine", bend, t, end);
    const bell = gain(g); bell.gain.setValueAtTime(0.3, t); bell.gain.setTargetAtTime(0, t, 0.09); osc(f * 7, "sine", bell, t, t + 0.5);
  };
  const bass = (n: number, t: number, len: number, loud = 0.2) => {
    const f = hz(n), lp = c.createBiquadFilter(), g = gain(out); lp.type = "lowpass"; lp.frequency.value = 700; lp.connect(g);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.012); g.gain.setTargetAtTime(loud * 0.6, t + 0.03, 0.25); g.gain.setTargetAtTime(0, t + len, 0.04);
    osc(f, "triangle", lp, t, t + len + 0.3); osc(f, "sine", gain(lp, 0.6), t, t + len + 0.3);
  };
  const flute = (n: number, t: number, len: number, from?: number) => {
    const f = hz(n), end = t + len + 0.3, g = gain(out), e = gain(send, 0.9), loud = 0.15;
    g.connect(e); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud * 0.8, t + 0.05); g.gain.linearRampToValueAtTime(loud, t + Math.max(0.08, len * 0.5)); g.gain.setTargetAtTime(0, t + len - 0.03, 0.06);
    const shake = c.createGain();
    shake.gain.setValueAtTime(0, t); shake.gain.linearRampToValueAtTime(f * 0.007, t + Math.min(len, 0.55)); osc(5.1, "sine", shake, t, end);
    for (const [k, v] of [[1, 1], [2, 0.26], [3, 0.14], [4, 0.05]] as const) {
      const o = osc(f * k, "sine", gain(g, v), t, end);
      if (from) { o.frequency.setValueAtTime(hz(from) * k, t); o.frequency.exponentialRampToValueAtTime(f * k, t + 0.13); }
      shake.connect(o.frequency);
    }
    const air = c.createBiquadFilter(), a = gain(g, 0.2); air.type = "bandpass"; air.frequency.value = f * 2; air.Q.value = 1.4; air.connect(a); hiss(air, t, end);
  };
  const kick = (t: number, loud = 0.46) => { const g = gain(out); g.gain.setValueAtTime(loud, t); g.gain.setTargetAtTime(0, t + 0.02, 0.075); const o = osc(110, "sine", g, t, t + 0.5); o.frequency.setValueAtTime(118, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.09); };
  const snare = (t: number, loud = 0.34) => { const f = c.createBiquadFilter(), g = gain(out), e = gain(send, 0.35); f.type = "bandpass"; f.frequency.value = 1900; f.Q.value = 0.6; f.connect(g); g.connect(e); g.gain.setValueAtTime(loud, t); g.gain.setTargetAtTime(0, t + 0.004, 0.055); hiss(f, t, t + 0.45); const b = gain(out); b.gain.setValueAtTime(loud * 0.7, t); b.gain.setTargetAtTime(0, t, 0.035); osc(196, "triangle", b, t, t + 0.2); };
  const hat = (t: number, loud: number, open = false) => { const f = c.createBiquadFilter(), g = gain(pan(out, 0.22)); f.type = "highpass"; f.frequency.value = 7200; f.connect(g); g.gain.setValueAtTime(loud, t); g.gain.setTargetAtTime(0, t, open ? 0.09 : 0.022); hiss(f, t, t + (open ? 0.5 : 0.16)); };

  for (let bar = first; bar < first + PIECE; bar++) {
    const ch = CHORDS[bar % 8], last = bar % 8 === 7, full = bar >= 2;
    ch.notes.forEach((n, i) => { const side = (i - 1.5) * 0.22; keys(n, at(bar, 0) + i * 0.014, BEAT * 2.2, 0.085, side); keys(n, at(bar, 10) + i * 0.01, BEAT * 1.2, 0.06, side); });
    if (bar % 4 === 1) keys(ch.notes[3] + 12, at(bar, 14), BEAT, 0.04, 0.3);
    bass(ch.root, at(bar, 0), BEAT * 1.4); bass(ch.root, at(bar, 7), BEAT * 0.45, 0.14); bass(last ? ch.root + 7 : ch.root + 12, at(bar, 10), BEAT * 0.9, 0.15); if (last) bass(44, at(bar, 14), BEAT * 0.45, 0.14);
    kick(at(bar, 0)); kick(at(bar, 7), 0.28); kick(at(bar, 10), 0.38);
    if (full) { snare(at(bar, 4)); snare(at(bar, 12)); if (last) { snare(at(bar, 15), 0.1); snare(at(bar, 14), 0.06); } }
    for (let s = 0; s < 16; s += full ? 1 : 2) if (s % 2 === 0 || s % 8 === 3 || s % 8 === 7) hat(at(bar, s), s % 4 === 0 ? 0.13 : s % 2 ? 0.07 : 0.2, full && s === 14 && bar % 2 === 1);
  }
  for (const [bar, step, len, n, from] of FLUTE) if (bar >= first && bar < first + PIECE) flute(n, at(bar, step), (len * BEAT) / 4, from);

  return c.startRendering();
}

export async function play(): Promise<AudioBuffer> {
  const made = await Promise.all(Array.from({ length: BARS / PIECE }, (_, i) => piece(i * PIECE)));
  // Each piece rings on into the next one, and the last into the first, so the loop has no seam.
  const n = Math.round(LONG * RATE), loop = new AudioBuffer({ length: n, numberOfChannels: 2, sampleRate: RATE });
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let ch = 0; ch < 2; ch++) {
    const to = loop.getChannelData(ch);
    made.forEach((m, i) => { const from = m.getChannelData(ch), start = Math.round(i * PIECE * BAR * RATE); for (let k = 0; k < from.length; k++) to[(start + k) % n] += from[k]; });
    // Pressed together a little, as tape does, so nothing is ever louder than it should be. Then the dust of a record.
    for (let i = 0; i < n; i++) to[i] = Math.tanh(to[i] * 1.5) * 0.85;
    for (let k = 0; k < 260; k++) { const p = Math.floor(rnd() * (n - 40)), v = (rnd() - 0.5) * 0.05; for (let i = 0; i < 24; i++) to[p + i] += v * Math.cos(i * 1.3) * (1 - i / 24); }
  }
  return loop;
}
