import { hz, type Groove, type Voice } from "../data";

/** Offset in samples of step i, with swing. `step` is one straight sixteenth. */
export const stepPos = (i: number, step: number, swing: number) =>
  Math.floor(i / 2) * 2 * step + (((i % 2) + 2) % 2 ? 2 * step * swing : 0);
export const loopLength = (bpm: number, sr: number) => Math.round((64 * 60 * sr) / bpm / 4);

export function makeNoise(ctx: { sampleRate: number }) {
  const b = new AudioBuffer({ length: ctx.sampleRate * 2, sampleRate: ctx.sampleRate }), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

/** An envelope that starts at zero, rises fast and decays exponentially. */
function env(ctx: BaseAudioContext, to: AudioNode, t: number, level: number, decay: number, attack = 0.0015) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(level, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0005, t + attack + decay);
  g.gain.linearRampToValueAtTime(0, t + attack + decay + 0.004);
  g.connect(to);
  return g;
}

export type Hit = { voice: Voice; time: number; out: GainNode; kill: (t: number) => void };

export function drum(
  ctx: BaseAudioContext, to: AudioNode, send: AudioNode | null, noise: AudioBuffer, voice: Voice,
  v: number, t: number, o: { percHz: number; hand: boolean; tight: number }, done?: () => void,
): Hit {
  const out = ctx.createGain();
  out.gain.value = v;
  out.connect(to);
  const srcs: AudioScheduledSourceNode[] = [];
  const nodes: AudioNode[] = [out];
  let wet: GainNode | null = null;
  if (send) { wet = ctx.createGain(); wet.gain.value = 0.08; out.connect(wet); wet.connect(send); nodes.push(wet); }
  const k = o.tight;
  const osc = (type: OscillatorType, f0: number, f1: number, glide: number, level: number, decay: number) => {
    const s = ctx.createOscillator();
    s.type = type;
    s.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(f1, t + glide);
    const e = env(ctx, out, t, level, decay * k);
    s.connect(e); s.start(t); s.stop(t + decay * k + 0.02);
    srcs.push(s); nodes.push(e);
  };
  const hiss = (type: BiquadFilterType, f: number, q: number, level: number, decay: number, at = 0) => {
    const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter();
    s.buffer = noise;
    fl.type = type; fl.frequency.value = Math.min(f, ctx.sampleRate / 2.2); fl.Q.value = q;
    const e = env(ctx, out, t + at, level, decay * k, 0.001);
    s.connect(fl).connect(e);
    s.start(t + at, Math.random() * 1.4); s.stop(t + at + decay * k + 0.02);
    srcs.push(s); nodes.push(fl, e);
  };
  if (voice === "kick" && o.hand) { osc("sine", 70, 98, 0.16, 0.95, 0.5); hiss("highpass", 2500, 0.7, 0.08, 0.012); }
  else if (voice === "kick") { osc("sine", 150, 47, 0.09, 0.95, 0.36); hiss("highpass", 2500, 0.7, 0.18, 0.012); }
  else if (voice === "snare") { hiss("bandpass", 1900, 0.6, 0.75, 0.17); osc("triangle", 190, 140, 0.06, 0.32, 0.11); }
  else if (voice === "hat") hiss("highpass", 7500, 0.7, 0.26, 0.045);
  else if (voice === "open") hiss("highpass", 7000, 0.7, 0.22, 0.26);
  else if (voice === "perc") {
    osc("sine", o.percHz, o.percHz, 0, 0.3, 0.13); osc("sine", o.percHz * 2.01, o.percHz * 2.01, 0, 0.13, 0.08);
    osc("sine", o.percHz * 3.02, o.percHz * 3.02, 0, 0.07, 0.05); hiss("bandpass", o.percHz * 3, 1, 0.1, 0.02);
  } else { for (const d of [0, 0.011, 0.023]) hiss("bandpass", 1500, 0.9, 0.5, 0.012, d); hiss("bandpass", 1500, 0.9, 0.55, 0.15, 0.024); }

  let left = srcs.length;
  srcs.forEach((s) => (s.onended = () => { if (--left === 0) { nodes.forEach((n) => n.disconnect()); done?.(); } }));
  return {
    voice, time: t, out,
    kill: (at) => {
      out.gain.cancelScheduledValues(at);
      out.gain.setValueAtTime(v, at);
      out.gain.linearRampToValueAtTime(0, at + 0.01);
      srcs.forEach((s) => { try { s.stop(at + 0.012); } catch { /* already stopped */ } });
    },
  };
}

/** A plucked string, rendered into a buffer so its pitch is exact. */
export function pluck(ctx: BaseAudioContext, freq: number, velocity: number, pick: number, tone: number) {
  const sr = ctx.sampleRate, period = sr / freq - 0.5, n = Math.floor(period), frac = period - n;
  const out = new Float32Array(Math.floor(sr * 2.5)), seed = new Float32Array(n + 1);
  // Nylon softens the starting noise, steel leaves it bright.
  const soft = (0.25 + 0.6 * velocity) * (tone === 0 ? 0.45 : tone === 1 ? 1.15 : 0.8);
  let low = 0, peak = 0;
  for (let i = 0; i <= n; i++) {
    low += (Math.random() * 2 - 1 - low) * Math.min(1, soft);
    seed[i] = low;
  }
  const gap = Math.max(1, Math.round(pick * n));
  const loss = 0.001 ** (1 / (freq * (1.2 + 200 / freq)));
  for (let i = 0; i < out.length; i++) {
    if (i <= n) out[i] = seed[i] - (i >= gap ? seed[i - gap] : 0);
    else {
      const a = out[i - n], b = out[i - n - 1], c = i - n - 2 < 0 ? 0 : out[i - n - 2];
      out[i] = loss * 0.5 * ((1 - frac) * (a + b) + frac * (b + c));
    }
    peak = Math.max(peak, Math.abs(out[i]));
  }
  const fade = Math.floor(sr * 0.05), buffer = ctx.createBuffer(1, out.length, sr);
  const w = (2 * Math.PI * freq * 4) / sr;
  for (let i = 0; i < out.length; i++) {
    let s = (0.6 * velocity * out[i]) / peak;
    if (tone === 2) s = s * 0.85 + 0.1 * velocity * Math.sin(w * i) * Math.exp((-3 * i) / sr);
    out[i] = s * Math.min(1, (out.length - i) / fade, i / 24);
  }
  buffer.copyToChannel(out, 0);
  return buffer;
}

export function impulse(ctx: { sampleRate: number }) {
  const n = Math.floor(ctx.sampleRate * 1.8), b = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: ctx.sampleRate });
  const k = 1 - Math.exp((-2 * Math.PI * 5000) / ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let low = 0;
    for (let i = 0; i < n; i++) { low += ((Math.random() * 2 - 1) * (1 - i / n) ** 3 - low) * k; d[i] = low; }
  }
  return b;
}

/** Presses a groove: chords, bass and voice, two passes, keeping the second. */
export async function press(g: Groove, sr: number): Promise<AudioBuffer> {
  const len = loopLength(g.bpm, sr), step = len / 64;
  const ctx = new OfflineAudioContext(2, len * 2, sr);
  const at = (bar: number, s: number) => stepPos(bar * 16 + s, step, g.swing) / sr;
  const s16 = step / sr;

  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass"; lp.Q.value = 0.5;
  lp.frequency.value = { keys: 2200, stab: 2600, pluck: 3200, skank: 1800, pad: 1500, drone: 1600, nylon: 3000 }[g.timbre];
  lp.connect(ctx.destination);
  const note = (type: OscillatorType, midi: number, t: number, level: number, dur: number, i: number, attack = 0.004, hold = false) => {
    const o = ctx.createOscillator(), e = ctx.createGain(), p = ctx.createStereoPanner();
    o.type = type; o.frequency.value = hz(midi); o.detune.value = i % 2 ? 4 : -4;
    p.pan.value = i % 2 ? 0.28 : -0.28;
    e.gain.setValueAtTime(0, t);
    e.gain.linearRampToValueAtTime(level, t + attack);
    if (hold) { e.gain.setValueAtTime(level, t + dur - 0.1); e.gain.linearRampToValueAtTime(0, t + dur + 0.12); }
    else e.gain.exponentialRampToValueAtTime(0.0004, t + dur);
    o.connect(e).connect(p).connect(lp);
    o.start(t); o.stop(t + dur + 0.13);
  };
  const saw = 0.34, tri = 0.75;

  for (let bar = 0; bar < 8; bar++) {
    const ch = g.chords[bar % 4], n = ch.length;
    const strike = (type: OscillatorType, steps: number[], level: number, dur: number, soft = 1) =>
      steps.forEach((s, k) => ch.forEach((m, i) => note(type, m, at(bar, s), ((k ? soft : 1) * level) / n, dur, i)));
    if (g.timbre === "keys") strike("triangle", [0, 7], tri, 2.2, 0.6);
    if (g.timbre === "stab") strike("sawtooth", [0, 3, 6, 10, 13], saw, 0.22);
    if (g.timbre === "skank") strike("sawtooth", [2, 6, 10, 14], saw, 0.12);
    if (g.timbre === "nylon") strike("triangle", [0, 3, 6, 10, 13], tri, 0.5);
    if (g.timbre === "pluck") for (let k = 0; k < 8; k++) note("triangle", ch[k % n] + 12, at(bar, k * 2), tri / 2.6, 0.5, k);
    if (g.timbre === "pad") ch.forEach((m, i) => note("sawtooth", m, at(bar, 0), saw / n, s16 * 16, i, 0.12, true));
    if (g.timbre === "drone") {
      [38, 45, 50, 50].forEach((m, k) => note("triangle", m, at(bar, k * 4), 0.3, 1.6, k));
      ch.forEach((m, i) => note("triangle", m, at(bar, 0), 0.4 / n, s16 * 16, i, 0.12, true));
    }

    // Bass sits in MIDI 28 to 39 whatever the chord.
    let root = Math.min(...ch);
    while (root > 39) root -= 12;
    while (root < 28) root += 12;
    [...g.bass].forEach((c, s) => {
      if (c === ".") return;
      const m = root + (c === "5" ? 7 : c === "o" ? 12 : 0), t = at(bar, s);
      let gap = 1;
      while (gap < 8 && g.bass[(s + gap) % 16] === ".") gap++;
      const dur = Math.min(0.9, s16 * gap * 0.95 + 0.05);
      for (const [type, level] of [["triangle", 0.42], ["sine", 0.25]] as const) {
        const o = ctx.createOscillator(), e = env(ctx, ctx.destination, t, level, dur, 0.005);
        o.type = type; o.frequency.value = hz(m); o.connect(e); o.start(t); o.stop(t + dur + 0.03);
      }
    });

    // The voice: a short "ah" that gives a scratch something bright to grab.
    for (const [s, m] of [[4, ch[n - 1]], [11, ch[1]]] as const) {
      const t = at(bar, s), o = ctx.createOscillator(), e = env(ctx, ctx.destination, t, 0.55, 0.2, 0.012);
      o.type = "sawtooth";
      o.frequency.setValueAtTime(hz(m) * 0.97, t); o.frequency.linearRampToValueAtTime(hz(m), t + 0.05);
      for (const [f, level] of [[730, 0.55], [1090, 0.33], [2440, 0.14]] as const) {
        const b = ctx.createBiquadFilter(), v = ctx.createGain();
        b.type = "bandpass"; b.frequency.value = f; b.Q.value = 7; v.gain.value = level * 2;
        o.connect(b).connect(v).connect(e);
      }
      o.start(t); o.stop(t + 0.23);
    }
  }

  const all = await ctx.startRendering();
  const out = new AudioBuffer({ numberOfChannels: 2, length: len, sampleRate: sr });
  let peak = 0;
  for (let c = 0; c < 2; c++) {
    const d = all.getChannelData(c).subarray(len, len * 2);
    for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(d[i]));
  }
  for (let c = 0; c < 2; c++) {
    const d = Float32Array.from(all.getChannelData(c).subarray(len, len * 2));
    for (let i = 0; i < len; i++) d[i] *= 0.8 / (peak || 1);
    out.copyToChannel(d, c);
  }
  return out;
}

export type LeadKind = 0 | 1 | 2;
/** One melody voice: silk, reed or bell. */
export class Lead {
  private oscs: OscillatorNode[] = [];
  private mod: OscillatorNode | null = null;
  private modGain: GainNode | null = null;
  private filter: BiquadFilterNode;
  private amp: GainNode;
  ended = false;
  constructor(private ctx: AudioContext, to: AudioNode, private kind: LeadKind, freq: number, cut: number, t: number, onEnd?: () => void) {
    this.filter = ctx.createBiquadFilter();
    this.filter.type = "lowpass"; this.filter.Q.value = kind === 1 ? 5 : 3;
    this.filter.frequency.value = kind === 1 ? cut * 0.6 : cut;
    this.amp = ctx.createGain();
    this.amp.gain.setValueAtTime(0, t);
    this.amp.gain.linearRampToValueAtTime(0.26, t + 0.025);
    this.filter.connect(this.amp).connect(to);
    const osc = (type: OscillatorType, ratio: number, detune: number, level: number) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = freq * ratio; o.detune.value = detune; g.gain.value = level;
      (o as OscillatorNode & { ratio: number }).ratio = ratio;
      o.connect(g).connect(this.filter); o.start(t);
      this.oscs.push(o);
    };
    if (kind === 0) { osc("sawtooth", 1, -3.5, 0.42); osc("sawtooth", 1, 3.5, 0.42); osc("sine", 0.5, 0, 0.5); }
    else if (kind === 1) osc("square", 1, 0, 0.5);
    else {
      osc("sine", 1, 0, 0.9);
      this.mod = ctx.createOscillator(); this.modGain = ctx.createGain();
      this.mod.frequency.value = freq * 3.5; this.modGain.gain.value = freq * 1.4;
      this.mod.connect(this.modGain).connect(this.oscs[0].frequency); this.mod.start(t);
    }
    this.oscs[0].onended = () => { this.ended = true; this.amp.disconnect(); this.filter.disconnect(); onEnd?.(); };
  }
  pitch(freq: number, t: number) {
    // Glide in about 45 ms, so it sings and does not step. Bells ring at once.
    const tc = this.kind === 2 ? 0.002 : 0.015;
    for (const o of this.oscs) o.frequency.setTargetAtTime(freq * (o as OscillatorNode & { ratio: number }).ratio, t, tc);
    this.mod?.frequency.setTargetAtTime(freq * 3.5, t, tc);
    this.modGain?.gain.setTargetAtTime(freq * 1.4, t, tc);
  }
  cut(f: number, t: number) { this.filter.frequency.setTargetAtTime(this.kind === 1 ? f * 0.6 : f, t, 0.02); }
  stop(t: number, release = 0.3) {
    const g = this.amp.gain;
    if ("cancelAndHoldAtTime" in g) g.cancelAndHoldAtTime(t);
    else (g as AudioParam).cancelScheduledValues(t);
    g.setTargetAtTime(0, t, release / 5);
    const end = Math.max(t, this.ctx.currentTime) + release + 0.15;
    [...this.oscs, this.mod].forEach((o) => { try { o?.stop(end); } catch { /* stopped */ } });
  }
}
