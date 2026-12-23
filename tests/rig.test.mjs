// The guitar processor without a browser: what it does to sound, and what it makes of pedals and files.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { build } from "vite";

const src = fileURLToPath(new URL("../src", import.meta.url));
const made = await build({ configFile: false, logLevel: "error", resolve: { alias: { "@": src } }, publicDir: false, ssr: { noExternal: true }, build: { ssr: fileURLToPath(new URL("./rig-entry.ts", import.meta.url)), write: false, minify: false } });
const { engine, kit, midi, tuner, riff } = await import(`data:text/javascript;base64,${Buffer.from((Array.isArray(made) ? made[0] : made).output[0].code).toString("base64")}`);
const SR = 48000, READY = kit.ready(), named = (n) => READY.find((p) => p.name === n);
const load = (p) => ({ order: p.order, on: Object.fromEntries(p.on.map((k) => [k, true])), knobs: Object.fromEntries(p.order.map((k) => [k, kit.realOf(k, kit.dialsOf(p, k), p.bpm)])), level: 10 ** (p.level / 20) });
const rigOf = (p, sr = SR) => { const r = new engine.Rig(sr); r.load(load(p)); return r; };
/** Runs sound through, and does something at the blocks named in `at`. */
function run(rig, x, at = {}) { const l = new Float32Array(x.length), r = new Float32Array(x.length), a = new Float32Array(128), b = new Float32Array(128); for (let i = 0; i + 128 <= x.length; i += 128) { at[i / 128]?.(rig); rig.run(x.subarray(i, i + 128), a, b, 128); l.set(a, i); r.set(b, i); } return [l, r]; }
const rms = (x, a = 0, b = x.length) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / (b - a)); }, top = (x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), dB = (v) => 20 * Math.log10(v + 1e-12);
const tone = (f, s, g = 0.2) => Float32Array.from({ length: Math.round(s * SR / 128) * 128 }, (_, i) => g * Math.sin((2 * Math.PI * f * i) / SR));
/** How strong one frequency is. */
const at = (x, f, from = 0) => { let a = 0, b = 0; const n = x.length - from; for (let i = 0; i < n; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n), p = (2 * Math.PI * f * i) / SR; a += x[from + i] * w * Math.cos(p); b += x[from + i] * w * Math.sin(p); } return (4 * Math.hypot(a, b)) / n; };
const only = (kind, v, more = {}) => ({ ...kit.blank(), order: [kind], on: [kind], knobs: { [kind]: v }, ...more });

test("every ready patch is heard, equally loud, and never clips", () => {
  const x = riff(SR), all = READY.map((p) => { const [l, r] = run(rigOf(p), x); assert.ok(top(l) < 0.98 && top(r) < 0.98, p.name); return [p.name, dB(rms(l))]; }); assert.equal(all.length, 12);
  for (const [n, v] of all) assert.ok(v > -24 && v < -11, `${n} ${v.toFixed(1)}`);
});
test("nothing plugged in means silence, with every ready patch", () => { const x = new Float32Array(SR); for (const p of READY) { const [l, r] = run(rigOf(p), x); assert.ok(dB(Math.max(top(l), top(r))) < -90, p.name); } });
test("an empty patch lets the guitar through as it is", () => { const x = tone(220, 0.5), [l] = run(rigOf({ ...kit.blank(), order: [], on: [] }), x); assert.ok(Math.abs(dB(rms(l, 9600)) - dB(rms(x, 9600))) < 0.1); });
test("any setting of any pedal stays within bounds, and stops when the guitar does", () => {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, x = new Float32Array(SR * 1.28); for (let i = 0; i < SR * 0.6; i++) x[i] = (rnd() * 2 - 1) * (i % 9000 < 4500 ? 1 : 0.05);
  const edge = () => [0, 1, rnd()][Math.floor(rnd() * 3)];
  for (let n = 0; n < 26; n++) { const knobs = Object.fromEntries(kit.PEDALS.map((p) => [p.kind, p.dials.map((d) => (d.pick ? Math.floor(rnd() * d.pick.length) : edge()))])), p = { ...kit.blank(), order: [...kit.KINDS].sort(() => rnd() - 0.5), on: kit.KINDS.filter(() => rnd() > 0.3), knobs, level: 12 }; const [l, r] = run(rigOf(p, n % 2 ? 48000 : 44100), x); assert.ok(l.every(Number.isFinite) && r.every(Number.isFinite) && top(l) < 1 && top(r) < 1, JSON.stringify(p)); }
  for (const t of [0, 1, 2, 3, 4]) { const [l] = run(rigOf(only("reverb", [t, 1, 1, 0, 1])), Float32Array.from({ length: SR * 6 }, (_, i) => (i < SR ? x[i % 20000] * 0.4 : 0))); assert.ok(rms(l, SR * 5) < rms(l, SR, SR * 2), `reverb ${t} dies away`); }
  const d = run(rigOf(only("delay", [1, 0, 0.3, 1, 1, 1])), Float32Array.from({ length: SR * 5 }, (_, i) => (i < SR ? x[i % 20000] * 0.4 : 0)))[0]; assert.ok(rms(d, SR * 4) < rms(d, SR, SR * 2));
});
test("a new patch comes in without a click, and within a hundredth of a second", () => {
  const step = (x) => { let m = 0; for (let i = 1; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); return m; }, x = tone(196, 1.2, 0.12), clean = { ...kit.blank(), order: ["eq"], on: ["eq"] }, other = { ...kit.blank(), order: ["eq"], on: ["eq"], knobs: { eq: [0.5, 0.5, 0.5, 0.5, 0.7] } };
  const calm = step(run(rigOf(other), x)[0]), [l] = run(rigOf(clean), x, { 200: (r) => r.load(load(other)) }); assert.ok(step(l) < calm * 2, `${step(l)} ${calm}`); const s = 200 * 128; assert.ok(rms(l, s + 480, s + 1440) > rms(l, s - 1920, s) * 1.2);
  // Pedals pressed and dials turned.
  const [q] = run(rigOf(clean), x, { 100: (r) => r.press("eq", false), 200: (r) => r.press("eq", true), 300: (r) => { r.quiet = true; } }); assert.ok(step(q) < calm * 1.5); assert.ok(dB(rms(q, 128 * 350)) < -60);
});
test("echoes of the old patch ring on after a change", () => {
  const x = new Float32Array(SR * 2); x.set(tone(330, 0.3, 0.3)); const wet = only("delay", [0, 0, 0.62, 0.5, 0.6, 0.5]), dry = { ...kit.blank(), order: [], on: [] }, s = Math.round((0.32 * SR) / 128), [l] = run(rigOf(wet), x, { [s]: (r) => r.load(load(dry)) }); assert.ok(rms(l, SR * 0.4, SR * 0.8) > 0.005);
  const [m] = run(rigOf(wet), x, { [s]: (r) => r.press("delay", false) }); assert.ok(rms(m, SR * 0.4, SR * 0.8) > 0.005);
});
test("distortion adds overtones, and next to nothing that isn't one", () => {
  const f = 1480, x = tone(f, 1, 0.3), [l] = run(rigOf({ ...kit.blank(), order: ["amp"], on: ["amp"], knobs: { amp: [3, 0.9, 0.5, 0.5, 0.5, 0.5, 0.6] } }), x), n = 24000, own = at(l, f, n); assert.ok(at(l, f * 3, n) > own * 0.05);
  let worst = 0; for (let g = 200; g < 12000; g += 61) if (Math.abs(g / f - Math.round(g / f)) > 0.04) worst = Math.max(worst, at(l, g, n)); assert.ok(dB(worst / own) < -42, dB(worst / own).toFixed(1));
});
test("pitch: an octave down is an octave down", () => { const [l] = run(rigOf(only("pitch", [0, 1, 0])), tone(440, 1)); assert.ok(at(l, 220, 12000) > at(l, 440, 12000) * 8); });
test("the noise gate closes on hum and opens for a note", () => { const p = only("gate", [0.4, 0.3]), quiet = run(rigOf(p), tone(50, 0.6, 0.0006))[0], loud = run(rigOf(p), tone(196, 0.6, 0.2))[0]; assert.ok(dB(rms(quiet, 12000)) < -100); assert.ok(Math.abs(dB(rms(loud, 12000)) - dB(0.2 / Math.SQRT2)) < 0.3); });
test("a delay that follows the tempo falls on the beat", () => { const v = [0, 1, 0, 0, 1, 1], x = new Float32Array(SR); x[0] = 0.8; const [l] = run(rigOf(only("delay", v, { bpm: 120 })), x); let i = 0; l.forEach((q, j) => { if (j > 2000 && Math.abs(q) > Math.abs(l[i] * (i > 2000))) i = j; }); assert.ok(Math.abs(i - SR / 2) < 60, String(i)); });

test("the tuner is right to a hundredth of a step, for guitar and bass", () => {
  for (const [f, note] of [[41.2, 28], [55, 33], [82.41, 40], [110, 45], [146.83, 50], [196, 55], [246.94, 59], [329.63, 64], [659.26, 76]]) for (const off of [-20, 0, 7]) { const g = f * 2 ** (off / 1200), x = Float32Array.from({ length: 8192 }, (_, i) => { const p = (2 * Math.PI * g * i) / SR; return 0.03 * Math.sin(p) + 0.05 * Math.sin(2 * p + 1) + 0.02 * Math.sin(3 * p); }), h = tuner.listen(x, SR); assert.equal(h?.note, note, `${f}`); assert.ok(Math.abs(h.cents - off) < 1.6, `${f} ${off} ${h.cents}`); }
  assert.equal(tuner.listen(new Float32Array(8192), SR), null); let s = 5; assert.equal(tuner.listen(Float32Array.from({ length: 8192 }, () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 0.2), SR), null);
});

test("foot pedals: patch numbers, switches that spring back, switches that stay, and the ones that move", () => {
  const { read, meant } = midi; assert.deepEqual(read([0xc2, 5]), { type: "pc", ch: 3, n: 5, v: 0 }); assert.deepEqual(read([0xb0, 11, 64]), { type: "cc", ch: 1, n: 11, v: 64 }); assert.equal(read([0x80, 60, 40]).v, 0); assert.equal(read([0xf8]).type, "clock"); assert.equal(read([0xe0, 0, 0]), null);
  const ties = [{ job: "next", type: "cc", ch: 1, n: 80 }, { job: "on:drive", type: "cc", ch: 1, n: 81, stays: true }, { job: "wah:1", type: "cc", ch: 1, n: 11 }, { job: "prev", type: "note", ch: 1, n: 60 }], held = new Map(), go = (d, ch = 0) => meant(read(d), ties, ch, held);
  assert.equal(go([0xb0, 80, 127])[0].job, "next"); assert.equal(go([0xb0, 80, 127]).length, 0); assert.equal(go([0xb0, 80, 0]).length, 0); assert.equal(go([0xb0, 80, 127]).length, 1);
  assert.equal(go([0xb0, 81, 127]).length, 1); assert.equal(go([0xb0, 81, 0]).length, 1); assert.deepEqual(go([0xb0, 11, 127]), [{ job: "wah:1", v: 1 }]); assert.equal(go([0xb1, 80, 127]).length, 0); assert.equal(go([0x90, 60, 90])[0].job, "prev"); assert.equal(go([0x90, 60, 0]).length, 0); assert.equal(go([0xb0, 80, 0], 2).length, 0);
  assert.deepEqual(midi.cleanTies([{ job: "next", type: "cc", ch: 1, n: 80, x: 1 }, { job: "erase", type: "cc", ch: 1, n: 1 }, { job: "next", type: "cc", ch: 17, n: 1 }, null, { job: "amp:0", type: "cc", ch: 1, n: 1 }, { job: "amp:1", type: "cc", ch: 1, n: 128 }]), [{ job: "next", type: "cc", ch: 1, n: 80 }]);
  const c = new midi.Clock(); let b = null; for (let i = 0; i < 60; i++) b = c.tick(i * (60000 / 93 / 24)) ?? b; assert.equal(b, 93); const t = new midi.Taps(); t.tap(0); t.tap(500); assert.equal(t.tap(1001), 120); assert.equal(t.tap(9000), null);
});
test("patches from files: what doesn't fit is left out, what fits comes back the same", () => {
  for (const p of READY) assert.ok(kit.same(kit.clean(JSON.parse(JSON.stringify(p)), 1), p), p.name); for (const x of [null, 3, "x", []]) { const c = kit.clean(x, 1); if (c) assert.equal(c.order.length, 0); }
  const c = kit.clean({ name: "a\u0000".repeat(60), order: ["amp", "amp", "bomb", "__proto__"], on: ["amp", "cab"], knobs: { amp: [99, -4, "x", NaN, Infinity], __proto__: [1] }, level: 900, bpm: -1 }, 7); assert.deepEqual([c.order, c.on, c.level, c.bpm, c.id], [["amp"], ["amp"], 12, 30, 7]); assert.ok(c.name.length <= kit.NAME); assert.deepEqual(c.knobs.amp.slice(0, 3), [4, 0, 0.5]); assert.ok(c.knobs.amp.every(Number.isFinite));
  assert.equal(kit.slotOf(0), "1A"); assert.equal(kit.slotOf(6), "2C"); assert.equal(engine.KINDS.join(), kit.KINDS.join());
});

test("the tuner reads every string to the cent, sharp or flat, through hum and hiss", () => {
  let seed = 7; const dice = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (const [low, high, notes] of [[60, 700, [40, 45, 50, 55, 59, 64]], [28, 300, [23, 28, 33, 38, 43]], [150, 1400, [55, 62, 69, 76]]]) for (const note of notes) for (const off of [-40, -3, 0, 12, 49]) {
    const f = 440 * 2 ** ((note - 69 + off / 100) / 12), x = Float32Array.from({ length: 16384 }, (_, i) => { let v = 0; for (let h = 1; h < 8; h++) v += Math.sin((2 * Math.PI * f * h * i) / SR + h) / h; return 0.1 * v + 0.004 * dice() + 0.006 * Math.sin((2 * Math.PI * 50 * i) / SR); });
    const got = tuner.listen(x, SR, low, high); assert.ok(got, `${note} ${off}`); assert.ok(Math.abs((got.note - note) * 100 + got.cents - off) < 2.5, `${note} ${off}: ${got.note} ${got.cents}`);
  }
  assert.equal(tuner.listen(new Float32Array(16384), SR), null); assert.equal(tuner.listen(Float32Array.from({ length: 16384 }, () => 0.05 * dice()), SR), null);
});
