import { useSyncExternalStore } from "react";

/** Tiny synthesised sound kit. Off until the visitor turns it on. */
let on = false;
let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let scratchGain: GainNode | null = null;
let scratchFilter: BiquadFilterNode | null = null;
const subs = new Set<() => void>();

function boot() {
  ctx ??= new AudioContext();
  void ctx.resume();
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    scratchFilter = ctx.createBiquadFilter();
    scratchFilter.type = "bandpass";
    scratchFilter.Q.value = 2.4;
    scratchGain = ctx.createGain();
    scratchGain.gain.value = 0;
    src.connect(scratchFilter).connect(scratchGain).connect(ctx.destination);
    src.start();
  }
}

export function toggleSound() {
  on = !on;
  if (on) {
    boot();
    tick(1);
  } else scratch(0);
  subs.forEach((f) => f());
}
export const useSound = () =>
  useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => on, () => false);

/** Detent click. `pitch` around 1. */
export function tick(pitch = 1) {
  if (!on || !ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const t = ctx.currentTime;
  o.type = "triangle";
  o.frequency.setValueAtTime(1500 * pitch, t);
  o.frequency.exponentialRampToValueAtTime(320 * pitch, t + 0.03);
  g.gain.setValueAtTime(0.12, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + 0.06);
}

/** Vinyl scratch, driven by record speed in radians per second. */
export function scratch(speed: number) {
  if (!ctx || !scratchGain || !scratchFilter) return;
  const s = Math.min(1, Math.abs(speed) / 14);
  scratchGain.gain.setTargetAtTime(on ? s * 0.22 : 0, ctx.currentTime, 0.02);
  scratchFilter.frequency.setTargetAtTime(350 + s * 2600, ctx.currentTime, 0.015);
}
