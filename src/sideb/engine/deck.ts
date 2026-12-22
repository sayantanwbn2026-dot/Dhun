import { stepPos } from "./synth";

/** How fast the motor reaches the speed it is asked for, per sample. */
const PULL = 0.00012;

/**
 * One record on one turntable, and the clock that comes with it.
 *
 * The worklet reports its position about 40 times a second. Between reports the
 * motor follows a known curve, so any musical position can be turned into an
 * exact time even while the record is speeding up or slowing down.
 */
export class Deck {
  readonly gain: GainNode;
  private node: AudioWorkletNode | null = null;
  private src: AudioBufferSourceNode | null = null;
  private srcGain: GainNode | null = null;
  private sr: number;
  private k: number;
  // clock
  t = 0; slip = 0; motor = 0; want = 0;
  /** What the needle is on, which differs from `slip` while the record is held. */
  private needle = { t: 0, pos: 0, rate: 0 };
  held = false;
  length: number;
  origin = 0;
  startAt = 0;

  constructor(private ctx: AudioContext, readonly buffer: AudioBuffer, to: AudioNode, worklet: boolean, public step: number, public swing: number) {
    this.sr = ctx.sampleRate;
    this.k = PULL * this.sr;
    this.length = buffer.length;
    this.gain = ctx.createGain();
    this.gain.connect(to);
    this.t = ctx.currentTime;
    if (worklet) {
      this.node = new AudioWorkletNode(ctx, "deck", { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
      this.node.connect(this.gain);
      this.node.port.onmessage = ({ data: m }) => {
        this.t = m.t; this.slip = m.slip; this.motor = m.motor;
        this.needle = { t: m.t, pos: m.pos, rate: m.rate };
      };
    }
  }

  private copies() {
    const l = this.buffer.getChannelData(0).slice();
    const r = this.buffer.numberOfChannels > 1 ? this.buffer.getChannelData(1).slice() : l.slice();
    return [l, r];
  }

  /** Put the needle down and let the motor pull it up to speed. */
  start(rate: number) {
    const now = this.ctx.currentTime;
    if (this.node) {
      const buf = this.copies();
      this.node.port.postMessage({ buf, motor: rate }, buf.map((b) => b.buffer));
    } else this.play(now, 0, 0, rate);
    this.t = now; this.slip = 0; this.motor = 0; this.want = rate;
  }

  /** Take over from another record: at speed already, reaching position 0 at `at`. */
  cue(rate: number, at: number, lead: number) {
    const from = -lead * rate * this.sr;
    if (this.node) {
      const buf = this.copies();
      this.node.port.postMessage({ buf, from, now: rate, at: at - lead }, buf.map((b) => b.buffer));
    } else this.play(at - lead, from, rate, rate);
    this.t = at - lead; this.slip = from; this.motor = this.want = rate; this.startAt = at;
    this.needle = { t: this.t, pos: from, rate };
  }

  setMotor(rate: number) {
    const now = this.ctx.currentTime;
    if (now > this.t) { const s = this.slipAt(now), m = this.motorAt(now); this.t = now; this.slip = s; this.motor = m; }
    this.want = rate;
    this.node?.port.postMessage({ motor: rate });
    this.src?.playbackRate.setTargetAtTime(rate, now, 1 / this.k);
  }

  motorAt(t: number) {
    const dt = t - this.t;
    return dt <= 0 ? this.motor : this.want + (this.motor - this.want) * Math.exp(-this.k * dt);
  }
  /** Position under the needle if nobody were holding the record. */
  slipAt(t: number) {
    const dt = t - this.t;
    if (dt <= 0) return this.slip + this.motor * dt * this.sr;
    return this.slip + this.sr * (this.want * dt + ((this.motor - this.want) * (1 - Math.exp(-this.k * dt))) / this.k);
  }
  /** The exact time a position will sound. Infinity if the motor stops first. */
  timeOf(pos: number) {
    if (pos <= this.slip) return this.motor > 0.02 ? this.t - (this.slip - pos) / (this.motor * this.sr) : -Infinity;
    if (this.want < 0.02 && pos >= this.slip + (this.sr * this.motor) / this.k) return Infinity;
    let dt = (pos - this.slip) / (Math.max(this.motor, this.want * 0.5, 0.02) * this.sr);
    for (let i = 0; i < 8; i++) {
      const err = this.slipAt(this.t + dt) - pos;
      if (Math.abs(err) < 0.01) break;
      dt = Math.max(0, dt - err / (Math.max(0.01, this.motorAt(this.t + dt)) * this.sr));
    }
    return this.t + dt;
  }
  /** What is truly under the needle at time t. Pictures of the record use this. */
  posAt(t: number) {
    if (!this.held && Math.abs(this.needle.pos - this.slip) < 4) return this.slipAt(t);
    return this.needle.pos + Math.max(-0.05, Math.min(0.05, t - this.needle.t)) * this.needle.rate * this.sr;
  }
  rateAt(t: number) { return this.held ? this.needle.rate : this.motorAt(t); }

  stepTime(i: number, swing: number) { return this.timeOf(this.origin + stepPos(i, this.step, swing)); }
  stepAt(t: number) { return (this.slipAt(t) - this.origin) / this.step; }

  grab() {
    if (this.held) return;
    this.held = true;
    this.node?.port.postMessage({ grab: 1 });
    if (this.src) this.grainGrab();
  }
  move(samples: number) {
    if (!this.held) return;
    if (this.node) this.node.port.postMessage({ move: samples });
    else this.grainMoved += samples;
  }
  drop() {
    if (!this.held) return;
    this.held = false;
    this.node?.port.postMessage({ drop: 1 });
    if (this.src) this.grainDrop();
  }
  end(after = 0) {
    window.setTimeout(() => {
      this.node?.port.postMessage({ end: 1 });
      this.node?.disconnect();
      try { this.src?.stop(); } catch { /* not started */ }
      clearInterval(this.grainTimer);
      this.gain.disconnect();
    }, after * 1000);
  }

  /* ---- without AudioWorklet (plain http): a looping source plus short grains ---- */
  private grainTimer = 0; private grainMoved = 0; private back: AudioBuffer | null = null;
  private play(at: number, from: number, rate: number, want: number) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.buffer; s.loop = true;
    s.playbackRate.setValueAtTime(rate, at);
    s.playbackRate.setTargetAtTime(want, at, 1 / this.k);
    this.srcGain = this.ctx.createGain();
    s.connect(this.srcGain).connect(this.gain);
    const n = this.buffer.length;
    s.start(at, (((from % n) + n) % n) / this.sr);
    this.src = s;
  }
  private grainGrab() {
    const now = this.ctx.currentTime;
    this.srcGain!.gain.setTargetAtTime(0, now, 0.004);
    this.needle = { t: now, pos: this.slipAt(now), rate: 0 };
    this.grainMoved = 0;
    if (!this.back) {
      this.back = new AudioBuffer({ numberOfChannels: this.buffer.numberOfChannels, length: this.buffer.length, sampleRate: this.sr });
      for (let c = 0; c < this.buffer.numberOfChannels; c++) this.back.copyToChannel(this.buffer.getChannelData(c).slice().reverse(), c);
    }
    this.grainTimer = window.setInterval(() => {
      const t = this.ctx.currentTime, dt = Math.max(0.005, t - this.needle.t);
      const rate = Math.max(-8, Math.min(8, this.grainMoved / (dt * this.sr)));
      this.grainMoved = 0;
      const n = this.buffer.length, pos = ((this.needle.pos % n) + n) % n;
      if (Math.abs(rate) > 0.05) {
        const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
        s.buffer = rate > 0 ? this.buffer : this.back;
        s.loop = true;
        s.playbackRate.value = Math.abs(rate);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.015);
        g.gain.setValueAtTime(1, t + 0.035); g.gain.linearRampToValueAtTime(0, t + 0.06);
        s.connect(g).connect(this.gain);
        s.start(t, (rate > 0 ? pos : n - pos) / this.sr); s.stop(t + 0.065);
        s.onended = () => g.disconnect();
      }
      this.needle = { t, pos: this.needle.pos + rate * dt * this.sr, rate };
    }, 40);
  }
  private grainDrop() {
    clearInterval(this.grainTimer);
    const now = this.ctx.currentTime;
    this.srcGain!.gain.setTargetAtTime(1, now, 0.004);
    this.needle = { t: now, pos: this.slipAt(now), rate: this.motorAt(now) };
  }
}
