import { heard, tickSeconds, warp, type Layer, type Part, type Piece } from "../model";
import { CLOSED, OPEN, pad } from "./drums";
import { noise, seeded, fall, filter } from "./dsp";
import { play, toneOf, type Voice } from "./tones";

/*
  THE MIXING DESK
  Every layer has a strip: tone, left and right, loudness, then a little to the
  room and to the echo. The same desk plays live and makes the file.
*/
type Strip = { in: GainNode; low: BiquadFilterNode; high: BiquadFilterNode; pan: StereoPannerNode; vol: GainNode; room: GainNode; echo: GainNode; meter: AnalyserNode | null; voice?: { all: GainNode; sides: GainNode }; open: Voice | null };
export type Sound = { buffer: AudioBuffer; /** Seconds of the original for each second of this one. */ speed: number; /** Played faster to keep time until a stretched copy is ready. */ rate: number; gain: number };
const RAMP = 0.012;
/** Three quarters up is the level it was made at. */
export const loudness = (v: number) => (v / 0.75) ** 2;

const rooms = new Map<number, AudioBuffer>();
function room(sr: number) {
  let b = rooms.get(sr);
  if (!b) {
    b = new AudioBuffer({ numberOfChannels: 2, length: Math.floor(sr * 1.9), sampleRate: sr });
    for (let c = 0; c < 2; c++) { const x = noise(sr, 1.9, seeded(41 + c)); fall(x, sr, 1.7, 0.004); filter(x, sr, "low", 5200); filter(x, sr, "high", 220); b.copyToChannel(x.subarray(0, b.length) as Float32Array<ArrayBuffer>, c); }
    rooms.set(sr, b);
  }
  return b;
}
const cuts = new Map<string, AudioBuffer>();
function padBuffer(kit: string, i: number, sr: number) { const k = `${kit}${i}/${sr}`; let b = cuts.get(k); if (!b) { const x = pad(kit, i, sr); b = new AudioBuffer({ length: x.length, numberOfChannels: 1, sampleRate: sr }); b.copyToChannel(x as Float32Array<ArrayBuffer>, 0); cuts.set(k, b); } return b; }

/** Holds the top down so many layers together never break up. */
export function master(ctx: BaseAudioContext, to: AudioNode) {
  const input = ctx.createGain(), c = ctx.createDynamicsCompressor(), out = ctx.createGain();
  input.gain.value = 0.62; c.threshold.value = -8; c.knee.value = 8; c.ratio.value = 10; c.attack.value = 0.003; c.release.value = 0.14;
  input.connect(c).connect(out).connect(to);
  return { input, out };
}

export class Desk {
  readonly bus: GainNode;
  private strips = new Map<number, Strip>();
  private verb: ConvolverNode; private delay: DelayNode;
  private live = new Set<Voice>();
  private songs = new Set<{ src: AudioBufferSourceNode; g: GainNode; end: number }>();
  constructor(readonly ctx: BaseAudioContext, to: AudioNode, private metered = false) {
    this.bus = ctx.createGain(); this.bus.connect(to);
    this.verb = ctx.createConvolver(); this.verb.buffer = room(ctx.sampleRate); const wet = ctx.createGain(); wet.gain.value = 0.9; this.verb.connect(wet).connect(this.bus);
    this.delay = ctx.createDelay(2); const back = ctx.createGain(), lp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter(), echo = ctx.createGain();
    back.gain.value = 0.38; lp.type = "lowpass"; lp.frequency.value = 3600; hp.type = "highpass"; hp.frequency.value = 260; echo.gain.value = 0.8;
    this.delay.connect(lp).connect(hp).connect(back).connect(this.delay); hp.connect(echo).connect(this.bus);
  }

  /** Brings every strip in line with the piece. */
  sync(p: Piece, now = 0) {
    const on = heard(p), smooth = now > 0, to = (x: AudioParam, v: number) => { if (smooth) x.setTargetAtTime(v, now, RAMP); else x.value = v; };
    to(this.delay.delayTime, Math.min(1.9, (60 / p.bpm) * 0.75));
    for (const [id, s] of this.strips) if (!p.layers.some((l) => l.id === id)) { s.vol.gain.setTargetAtTime(0, now, RAMP); this.strips.delete(id); setTimeout(() => { s.vol.disconnect(); s.pan.disconnect(); }, 200); }
    for (const l of p.layers) {
      const s = this.strip(l), top = this.ctx.sampleRate / 2.05;
      to(s.low.frequency, l.tone < 0 ? 180 * (top / 180) ** (1 + l.tone) : top); to(s.high.frequency, l.tone > 0 ? 20 * 90 ** l.tone : 10);
      to(s.pan.pan, l.pan); to(s.vol.gain, on(l) ? loudness(l.vol) : 0); to(s.room.gain, l.room ** 1.5); to(s.echo.gain, l.echo ** 1.4 * 0.9);
      if (s.voice) { to(s.voice.all.gain, l.song!.voice ? 1 : 0); to(s.voice.sides.gain, l.song!.voice ? 0 : 1); }
    }
  }
  private strip(l: Layer) {
    const old = this.strips.get(l.id);
    if (old) return old;
    const c = this.ctx, g = () => c.createGain(), b = (type: BiquadFilterType) => { const f = c.createBiquadFilter(); f.type = type; f.Q.value = 0.6; return f; };
    const s: Strip = { in: g(), low: b("lowpass"), high: b("highpass"), pan: c.createStereoPanner(), vol: g(), room: g(), echo: g(), meter: null, open: null };
    s.vol.gain.value = 0;
    if (l.kind === "song") {
      // A singer stands in the middle. What differs between left and right stays, with the bass and the air put back.
      const all = g(), sides = g(), sum = g(), split = c.createChannelSplitter(2), join = c.createChannelMerger(2), mono = g(), half = (v: number) => { const x = g(); x.gain.value = v; return x; };
      s.in.channelCount = 2; s.in.channelCountMode = "explicit"; s.in.connect(all).connect(sum); s.in.connect(split);
      ([[0, 0.5, 0], [1, -0.5, 0], [0, -0.5, 1], [1, 0.5, 1]] as const).forEach(([from, v, to]) => { const x = half(v); split.connect(x, from); x.connect(join, 0, to); });
      mono.channelCount = 1; mono.channelCountMode = "explicit"; const l1 = b("lowpass"), l2 = b("lowpass"), h1 = b("highpass"); l1.frequency.value = l2.frequency.value = 130; h1.frequency.value = 9500;
      s.in.connect(mono); mono.connect(l1).connect(l2).connect(sides); mono.connect(h1).connect(sides); join.connect(sides); sides.connect(sum); sum.connect(s.low);
      s.voice = { all, sides };
    } else s.in.connect(s.low);
    s.low.connect(s.high).connect(s.pan).connect(s.vol).connect(this.bus);
    s.vol.connect(s.room).connect(this.verb); s.vol.connect(s.echo).connect(this.delay);
    if (this.metered) { s.meter = c.createAnalyser(); s.meter.fftSize = 512; s.vol.connect(s.meter); }
    this.strips.set(l.id, s);
    return s;
  }
  meter(id: number) { return this.strips.get(id)?.meter ?? null; }

  /** One note or one hit. With no length it lasts until it is let go. */
  start(l: Layer, p: number, v: number, t: number, len: number | null): Voice {
    const s = this.strip(l); t = Math.max(0, t);
    let voice: Voice;
    if (l.kind === "drums") {
      const c = this.ctx, src = c.createBufferSource(), g = c.createGain(), level = 0.62 * (0.12 + 0.88 * (v / 127) ** 1.5);
      src.buffer = padBuffer(l.sound, p, c.sampleRate); g.gain.value = level; src.connect(g).connect(s.in); src.start(t);
      const kill = (at: number, r = 0.012) => { if (at >= voice.end) return; g.gain.setTargetAtTime(0, at, r); try { src.stop(at + r * 7); } catch { /* it has stopped */ } voice.end = at + r * 7; };
      voice = { start: t, end: t + src.buffer.duration, off: () => {}, kill };
      src.onended = () => { g.disconnect(); this.live.delete(voice); };
      if ((p === CLOSED || p === OPEN) && s.open && s.open.start < t) s.open.kill(t);
      if (p === OPEN) s.open = voice; else if (p === CLOSED) s.open = null;
    } else voice = play(this.ctx, toneOf(l.sound), p, v, t, len, s.in, () => this.live.delete(voice));
    this.live.add(voice);
    return voice;
  }
  /** Part of a song, from a place inside it. */
  song(l: Layer, x: Part, sound: Sound, tick: number, until: number, t: number, p: Piece) {
    const spt = tickSeconds(p.bpm), k = sound.rate, into = (warp(tick, p.swing) - warp(x.at, p.swing)) * spt, len = (warp(until, p.swing) - warp(tick, p.swing)) * spt;
    const from = x.from / sound.speed + into * k;
    if (len <= 0.01 || from >= sound.buffer.duration) return;
    t = Math.max(0, t);
    const c = this.ctx, src = c.createBufferSource(), g = c.createGain(), end = t + Math.min(len, (sound.buffer.duration - from) / k);
    src.buffer = sound.buffer; src.playbackRate.value = k; src.connect(g).connect(this.strip(l).in);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(sound.gain, t + 0.004); g.gain.setValueAtTime(sound.gain, Math.max(t + 0.004, end - 0.006)); g.gain.linearRampToValueAtTime(0, end);
    src.start(t, Math.max(0, from)); src.stop(end + 0.01);
    const me = { src, g, end }; this.songs.add(me); src.onended = () => { g.disconnect(); this.songs.delete(me); };
  }
  hushSongs(t: number) { for (const s of this.songs) { if (s.end <= t) continue; s.g.gain.cancelScheduledValues(t); s.g.gain.setTargetAtTime(0, t, 0.004); try { s.src.stop(t + 0.03); } catch { /* it has stopped */ } s.end = t; } }
  hush(t: number) { for (const v of this.live) v.kill(t); this.hushSongs(t); }
}
