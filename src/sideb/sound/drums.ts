import { drive, fall, filter, finish, make, mix, noise, ring, seeded, slide, type Rand } from "./dsp";
import { k } from "@/content/say";

/*
  THE KITS
  Ten pads each, in the same order everywhere, so a beat keeps its sense when
  the kit changes: low, backbeat, clap, tick, closed, open, two toms, colour, crash.
*/
type Pad = readonly [name: string, make: (sr: number, r: Rand) => Float32Array];
export type Kit = { id: string; name: string; about: string; pads: readonly Pad[] };

const kick = (o: { from: number; to: number; glide: number; len: number; click: number; warm: number }) => (sr: number, r: Rand) => {
  const x = fall(slide(sr, o.len, o.from, o.to, o.glide), sr, o.len, 0.0008);
  mix(x, fall(filter(noise(sr, 0.02, r), sr, "high", 2200), sr, 0.016), o.click);
  return finish(o.warm > 0 ? drive(x, o.warm) : x, sr, 0.95);
};
const snare = (o: { f: number; body: number; snap: number; len: number; bright: number }) => (sr: number, r: Rand) => {
  const x = make(sr, o.len + 0.05);
  mix(x, fall(slide(sr, 0.2, o.f * 1.7, o.f, 0.012), sr, 0.16), o.body); mix(x, fall(slide(sr, 0.14, o.f * 2.6, o.f * 1.72, 0.01), sr, 0.1), o.body * 0.5);
  mix(x, fall(filter(filter(noise(sr, o.len, r), sr, "high", 1100), sr, "peak", o.bright, 0.8, 7), sr, o.len, 0.0006), o.snap);
  return finish(drive(x, 1.3), sr, 0.85);
};
const clap = (len: number, f = 1500) => (sr: number, r: Rand) => {
  const x = make(sr, len + 0.05);
  [0, 0.0105, 0.021].forEach((at, i) => mix(x, fall(noise(sr, 0.014, r), sr, 0.016), 0.8 + i * 0.1, Math.floor(at * sr)));
  mix(x, fall(noise(sr, len, r), sr, len), 0.75, Math.floor(0.03 * sr));
  return finish(filter(filter(x, sr, "band", f, 0.9), sr, "high", 600), sr, 0.8);
};
/** Six square tones that don't agree with each other: metal. */
const metal = (sr: number, seconds: number, base: number, r: Rand) => {
  const x = make(sr, seconds), f = [1, 1.342, 1.2312, 1.6532, 1.9523, 2.1523].map((k) => k * base), p = f.map(() => r());
  for (let i = 0; i < x.length; i++) { let v = 0; for (let k = 0; k < 6; k++) { p[k] += f[k] / sr; if (p[k] >= 1) p[k] -= 1; v += p[k] < 0.5 ? 1 : -1; } x[i] = v / 6; }
  return x;
};
const hat = (len: number, o: { base?: number; air?: number; low?: number } = {}) => (sr: number, r: Rand) => {
  const x = metal(sr, len, o.base ?? 410, r); for (let i = 0; i < x.length; i++) x[i] = x[i] * (1 - (o.air ?? 0.45)) + (r() * 2 - 1) * (o.air ?? 0.45);
  return finish(fall(filter(filter(x, sr, "high", o.low ?? 7000), sr, "high", o.low ?? 7000), sr, len, 0.0004), sr, 0.55);
};
const crash = (len: number, low = 3200) => (sr: number, r: Rand) => {
  const x = metal(sr, len, 295, r); for (let i = 0; i < x.length; i++) x[i] = x[i] * 0.45 + (r() * 2 - 1) * 0.55;
  const y = filter(x, sr, "high", low); fall(y, sr, len, 0.001); mix(y, fall(filter(noise(sr, 0.12, r), sr, "band", 5200, 0.6), sr, 0.12), 0.8);
  return finish(y, sr, 0.6);
};
const tom = (f: number, len: number) => (sr: number, r: Rand) => { const x = fall(slide(sr, len, f * 1.55, f, 0.035), sr, len, 0.0008); mix(x, fall(slide(sr, len, f * 2.4, f * 1.6, 0.03), sr, len * 0.4), 0.3); mix(x, fall(filter(noise(sr, 0.03, r), sr, "band", 1800), sr, 0.025), 0.4); return finish(x, sr, 0.85); };
const rim = (f: number) => (sr: number, r: Rand) => { const x = ring(sr, 0.12, [[f, 0.7, 0.07], [f * 2.36, 0.5, 0.045], [f * 0.52, 0.35, 0.06]]); mix(x, fall(filter(noise(sr, 0.01, r), sr, "high", 3000), sr, 0.008), 0.5); return finish(x, sr, 0.7); };
const wood = (f: number, len = 0.16) => (sr: number) => finish(ring(sr, len, [[f, 1, len], [f * 2.01, 0.42, len * 0.6], [f * 3.02, 0.2, len * 0.4]]), sr, 0.65);
const shaker = (len: number) => (sr: number, r: Rand) => { const x = filter(noise(sr, len, r), sr, "band", 6400, 0.8); for (let i = 0; i < x.length; i++) { const t = i / x.length; x[i] *= t < 0.35 ? (t / 0.35) ** 1.5 : ((1 - t) / 0.65) ** 1.6; } return finish(x, sr, 0.5); };
/** Runs a sound through an old sampler: fewer steps, less air. */
const old = (f: (sr: number, r: Rand) => Float32Array, top = 7000) => (sr: number, r: Rand) => { const x = f(sr, r), every = Math.round(sr / 22000); let v = 0; for (let i = 0; i < x.length; i++) { if (i % every === 0) v = Math.round(x[i] * 200) / 200; x[i] = v; } return finish(filter(drive(x, 1.6), sr, "low", top), sr, 0.88); };

/** A tuned skin: the black spot on a tabla pulls its partials into a real note. */
const skin = (f: number, parts: [number, number, number][], tap: number) => (sr: number, r: Rand) => { const x = ring(sr, Math.max(...parts.map((p) => p[2])) * 1.05, parts.map(([k, l, d]) => [f * k, l, d] as const)); mix(x, fall(filter(noise(sr, 0.02, r), sr, "band", 2600, 0.7), sr, 0.014), tap); return finish(x, sr, 0.8); };
/** The bass drum of the pair: the heel of the hand slides, and the note rises. */
const baya = (f: number, rise: number, len: number) => (sr: number, r: Rand) => { const x = fall(slide(sr, len, f * 1.35, f, 0.02, rise), sr, len, 0.002); mix(x, fall(slide(sr, len, f * 2.7, f * 2, 0.02, rise * 2), sr, len * 0.5), 0.28); mix(x, fall(filter(noise(sr, 0.03, r), sr, "band", 700, 0.8), sr, 0.03), 0.35); return finish(x, sr, 0.95); };
const both = (a: (sr: number, r: Rand) => Float32Array, b: (sr: number, r: Rand) => Float32Array) => (sr: number, r: Rand) => { const x = a(sr, r), y = b(sr, r), z = new Float32Array(Math.max(x.length, y.length)); mix(z, x, 0.75); mix(z, y, 0.7); return finish(z, sr, 0.95); };

const NA = skin(330, [[1, 0.35, 0.5], [2, 1, 0.75], [3, 0.7, 0.6], [4, 0.32, 0.4], [5, 0.2, 0.25]], 0.7), GE = baya(82, 46, 0.62);
const STUDIO = [k("Kick"), k("Snare"), k("Clap"), k("Rim"), k("Closed hat"), k("Open hat"), k("Low tom"), k("High tom"), k("Block"), k("Crash")] as const;
const kit = (id: string, name: string, about: string, names: readonly string[], makes: Pad[1][]): Kit => ({ id, name, about, pads: names.map((n, i) => [n, makes[i]] as const) });

export const KITS: readonly Kit[] = [
  kit("studio", k("Studio kit"), k("A dry, natural drum set"), STUDIO, [kick({ from: 160, to: 52, glide: 0.022, len: 0.38, click: 0.5, warm: 1.2 }), snare({ f: 185, body: 0.55, snap: 0.8, len: 0.24, bright: 3600 }), clap(0.2), rim(820), hat(0.07), hat(0.42), tom(88, 0.5), tom(150, 0.38), wood(860), crash(1.9)]),
  kit("deep", k("Deep kit"), k("Long, low kicks for hip hop and trap"), STUDIO, [kick({ from: 190, to: 43, glide: 0.018, len: 1.15, click: 0.25, warm: 2 }), snare({ f: 205, body: 0.4, snap: 0.9, len: 0.2, bright: 5200 }), clap(0.26, 1250), rim(1680), hat(0.045, { base: 540, low: 8200 }), hat(0.3, { base: 540, low: 8000 }), tom(66, 0.7), tom(112, 0.5), wood(560, 0.3), crash(1.6, 4200)]),
  kit("house", k("House kit"), k("Punchy, for the dance floor"), STUDIO, [kick({ from: 230, to: 50, glide: 0.028, len: 0.3, click: 0.7, warm: 2.4 }), snare({ f: 225, body: 0.5, snap: 0.75, len: 0.16, bright: 4400 }), clap(0.24, 1700), rim(1150), hat(0.05, { air: 0.7 }), hat(0.32, { air: 0.65, low: 6200 }), tom(98, 0.3), tom(165, 0.24), wood(560, 0.12), crash(1.4)]),
  kit("dusty", k("Dusty kit"), k("Soft and worn, like an old record"), STUDIO, [old(kick({ from: 135, to: 56, glide: 0.03, len: 0.32, click: 0.3, warm: 1.4 }), 4200), old(snare({ f: 172, body: 0.6, snap: 0.7, len: 0.2, bright: 2700 }), 5600), old(clap(0.16, 1300), 5200), old(rim(740), 5600), old(hat(0.06, { low: 5200 }), 8000), old(hat(0.3, { low: 4800 }), 7600), old(tom(82, 0.42), 4200), old(tom(138, 0.32), 4600), shaker(0.11), old(crash(1.3, 2400), 6200)]),
  kit("tabla", k("Tabla"), k("The two hand drums of India"), ["Ge", k("Dha"), k("Clap"), k("Tin"), "Te", k("Tun"), k("Dhol, low"), k("Dhol, high"), "Na", k("Bells")],
    [GE, both(GE, NA), clap(0.14, 1900), skin(330, [[1, 1, 0.55], [2, 0.3, 0.3], [3, 0.12, 0.2]], 0.25), skin(520, [[1, 0.5, 0.05], [2.2, 0.5, 0.04], [3.7, 0.4, 0.03]], 1), skin(247, [[1, 1, 0.9], [2, 0.16, 0.4]], 0.15), baya(66, 0, 0.42), skin(236, [[1, 0.9, 0.16], [1.6, 0.6, 0.11], [2.3, 0.45, 0.08]], 0.9), NA, (sr) => finish(ring(sr, 1.3, [[2310, 1, 1.2], [2342, 0.8, 1.1], [5170, 0.5, 0.7], [7890, 0.25, 0.4]]), sr, 0.4)]),
];
export const kitOf = (id: string) => KITS.find((k) => k.id === id) ?? KITS[0];
/** The closed hat stops the open one, as it does on a real stand. */
export const CLOSED = 4, OPEN = 5;

const ready = new Map<string, Float32Array>();
export function pad(id: string, i: number, sr: number) {
  const k = kitOf(id), key = `${k.id}${i}/${sr}`;
  let x = ready.get(key);
  if (!x) ready.set(key, (x = k.pads[i][1](sr, seeded(i * 977 + k.id.length * 31 + 5))));
  return x;
}
