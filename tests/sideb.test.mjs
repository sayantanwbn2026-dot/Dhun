// Side B without a browser: pieces that were saved before must still open, whatever arrives in a link must do no harm, and the tools must keep notes in order.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { build } from "vite";

const src = fileURLToPath(new URL("../src", import.meta.url));
const made = await build({ configFile: false, logLevel: "error", resolve: { alias: { "@": src } }, publicDir: false, ssr: { noExternal: true }, build: { ssr: fileURLToPath(new URL("./sideb-entry.ts", import.meta.url)), write: false, minify: false } });
const { model, recipe, tools, starters, make, fx, midi, fromMidi, readMidi, zip, unzip, take, wavBytes } = await import(`data:text/javascript;base64,${Buffer.from((Array.isArray(made) ? made[0] : made).output[0].code).toString("base64")}`);
/** Without the numbers things are given while a piece is open, and with notes in the order saving puts them. */
const plain = (x) => JSON.parse(JSON.stringify(x, (k, v) => (k === "id" || v === undefined ? undefined : k === "notes" ? [...v].sort((a, b) => a.t - b.t || a.p - b.p) : v)));
const bytes = (b) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Saved by the version before this one, just as they sit in people's accounts and links. */
const SAVED = [{"code":"Aw1NaWRuaWdodCBDaGFpTjoVBQQLABgEWDAYBFgwGARYMBgEWBgYCFgYGARYMBgEWAAYCFgwGARYMBgEWBgYBFgEEAAYAHYAGARYMBgEWDAYAXYAGARYMBgAWAAYBFgYGAhYGBgEWDAYAFgAGARYABgIWDAYAXYAGARYMBgEWBgYBFgQDACJASZokAFbJlhgiQEtWJABiQEfaJABWx9YYIkBJliQAYkBJGiQAVskWGCJAStYkAGJASFokAFbIVhgiQEoWBAoAKgBMlQAqAE5VACoATxUAKgBQFQAqAFBVKgB2AEyRADYATlEANgBPEQA2AFARADYAUFE2AGoAStUAKgBNVQAqAE5VACoATtUAKgBPlSoAdgBK0QA2AE1RADYATlEANgBO0QA2AE-RNgBqAEwVACoATdUAKgBO1QAqAE-VACoAUBUqAHYATBEANgBN0QA2AE7RADYAT5EANgBQETYAagBLVQAqAE0VACoATdUAKgBO1QAqAE8VKgB2AEtRADYATREANgBN0QA2AE7RADYATxEEBMAdlRckAEuWE4wRlhcSEZUTkguVk4wdltckAEuW04wRltcSEZbTkguWE4wdltckAEuW04wRlhcSEZWTkguVE4wdlFckAEuT04wRlFcSHZFTgQAAwAASzIyCAACABAAEDABAQUBAEsyMgAAARAwAgEBAgA-MjIeAAEAQAMBDwMAPDIyIx4BICAE","layers":[["drums","dusty",2,27],["tone","finger",1,12],["tone","electric",1,40],["tone","flute",1,19]],"name":"Midnight Chai","bpm":78},{"code":"Aw1Nb25zb29uIExvY2FsWjICBQQGABgIWGAYCFgwGARYMBgIWDAYBFhgGAhYBAkAGAB2ABgIWDAYAFgwGAhYMBgEWDAYCFgwGARYMBgAdjAYCFgQCAC2ASZooAJbLVhgtgEmaKACWy1YYLYBH2igAlsmWGC2ASZooAJbLVgQFACAAzJKAIADOUoAgAM-SgCAA0BKAIADQkqAA4ADMkoAgAM5SgCAAz5KAIADQEoAgANCSoADgAMrSgCAAzdKAIADO0oAgAM-SgCAA0BKgAOAAzJKAIADOUoAgAM-SgCAA0BKAIADQkoQEwBGSlxIRkdOSF5FTmAuR04wXkpckAEuTk4wRlFcSEZMTkguR04wXk5cYEZKXEhGTE5IXkpOYC5FTjBeQFyQAS4-TjBGPlxIRkBOSI4BSk4EAAQAAEsyMggAAgAQABAwAQEGAQBLMjIAAAEQMAIBCgIAPjIyHgABAEADAQ8DADwyMiMeASAgBA","layers":[["drums","tabla",2,15],["tone","sub",1,8],["tone","sitar",1,20],["tone","flute",1,19]],"name":"Monsoon Local","bpm":90}];

test("pieces saved by the version before still open, and stay as they were", () => {
  for (const old of SAVED) {
    const p = recipe.decode(old.code); assert.ok(p, old.name);
    assert.equal(p.name, old.name); assert.equal(p.bpm, old.bpm);
    assert.deepEqual(p.layers.map((l) => [l.kind, l.sound, l.parts.length, l.parts.reduce((n, x) => n + x.notes.length, 0)]), old.layers);
    assert.deepEqual(plain(recipe.decode(recipe.encode(p))), plain(p), "and saving them again changes nothing");
  }
});
test("beats from the first Side B open too", () => {
  const grid = new Array(24).fill(0); grid[0] = 0b01000001;
  for (const head of [[1, 2, 0b0101010, 0, 55, 0b01100], [2, 6, 0, 10, 50, 0b01000, 120]]) { const p = recipe.decode(bytes([...head, ...grid, 1, 4, 0x35, 0, 0])); assert.ok(p, String(head)); assert.ok(p.layers.length >= 4); assert.ok(p.layers[0].parts[0].notes.length); }
});
test("every finished piece survives being saved", () => { for (let i = 0; i < 8; i++) { const p = starters.starter(i); assert.deepEqual(plain(recipe.decode(recipe.encode(p))), plain(p)); } });

/** A piece that uses everything there is. */
const full = () => {
  const { layer, part, uid, barOf } = model, bar = barOf({ meter: 7 }), notes = [{ t: 0, d: 24, p: 60, v: 100 }, { t: 31, d: 7, p: 64, v: 1 }, { t: 48, d: 200, p: 67, v: 127 }], eq = fx.effect("eq", { 3: 0.25 }), filter = { ...fx.effect("filter"), on: false }, delay = fx.effect("delay");
  const own = { file: "sabc123", name: "Door, closing", from: 0.0123, to: 1.5 };
  return {
    name: "Everything ✓", bpm: 133, swing: 0.56, root: 9, minor: true, scale: "todi", meter: 7, marks: [{ t: 0, name: "Intro" }, { t: bar * 4, name: "Chorus" }],
    master: { vol: 0.812, fx: [fx.effect("limiter")], autos: [{ id: uid(), to: "vol", on: true, dots: [{ t: 0, v: 0 }, { t: bar * 2, v: 0.75 }] }] },
    layers: [
      layer("drums", "techno", 0, [part(0, 4, 1, [{ t: 0, d: 24, p: 15, v: 90 }], 0, bar)], { pads: { 0: { tune: 0.25, len: 0.4, rev: true }, 3: { kit: "r808", pad: 8, vol: 0.9 }, 15: { own, name: "Door", pan: 0.1, mute: true } } }),
      layer("tone", "synth", 1, [{ ...part(0, 2, 2, notes, 0, bar), link: 3 }, { ...part(3, 2, 2, notes, 0, bar), link: 3, mute: true }], { name: "My lead", patch: { cut: 0.333, mono: 1, glide: 0.5 }, fx: [eq, filter, delay], autos: [{ id: uid(), to: `fx:${delay.id}:4`, on: false, dots: [{ t: 5, v: 0.1 }, { t: 900, v: 0.9 }] }, { id: uid(), to: "pan", on: true, dots: [{ t: 0, v: 0.5 }] }] }),
      layer("tone", "own", 2, [part(1, 1, 1, notes.slice(0, 2), 0, bar)], { own: { ...own, key: 57, loop: true } }),
      layer("song", "song", 3, [{ ...part(0, 2, 2, [], 1.25, bar), loop: 384, in: 48, out: 96 }], { song: { file: "fxyz9", name: "My song", seconds: 200.5, bpm: 120.25, first: 0.123, fit: true, voice: false, pitch: -5, back: true } }),
    ],
  };
};
/** Lines name an effect by its number, and numbers are given out again when a piece opens. */
const byPlace = (p) => { const q = structuredClone(p); for (const s of [...q.layers, q.master]) for (const a of s?.autos ?? []) if (a.to.startsWith("fx:")) { const [, id, i] = a.to.split(":"); a.to = `${s.fx.findIndex((e) => e.id === +id)}:${i}`; } return plain(q); };
test("a piece with effects, lines, own sounds and odd bars survives being saved", () => { const p = full(), q = recipe.decode(recipe.encode(p)); assert.ok(q); assert.deepEqual(byPlace(q), byPlace(p)); });
test("nothing in a link can break the page", () => {
  for (const bad of ["", "x", "====", "<script>", "A".repeat(40000), "BA", "BAAA", "_".repeat(300)]) assert.equal(recipe.decode(bad), null, bad.slice(0, 9));
  const good = Uint8Array.from(atob(recipe.encode(full()).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  let opened = 0, seed = 7; const rand = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let i = 0; i < 6000; i++) {
    const b = Uint8Array.from(good.subarray(0, i % 3 ? good.length : rand(good.length))); for (let k = 0; k <= rand(3); k++) if (b.length) b[rand(b.length)] = rand(256);
    const p = recipe.decode(bytes(b)); if (!p) continue; opened++;
    assert.ok(p.bpm >= 50 && p.bpm <= 200 && p.swing >= 0.5 && p.swing <= 0.66 && p.layers.length <= model.MOST_LAYERS);
    for (const l of p.layers) {
      for (const v of [l.vol, l.room, l.echo, ...Object.values(l.patch ?? {}), ...(l.fx ?? []).flatMap((e) => e.v), ...(l.autos ?? []).flatMap((a) => a.dots.map((d) => d.v))]) assert.ok(v >= 0 && v <= 1);
      let end = 0; for (const x of l.parts) { assert.ok(x.at >= end && x.len > 0 && x.at + x.len <= model.END); end = x.at + x.len; for (const n of x.notes) assert.ok(n.t >= 0 && n.t < x.loop && n.d >= 1 && n.v >= 1 && n.v <= 127 && n.p <= 108); }
      for (const id of model.filesOf(l)) assert.match(id, /^\w*$/);
    }
    assert.ok(recipe.decode(recipe.encode(p), 1e6), "and it can be saved again");
  }
  assert.ok(opened > 100, `${opened} opened`);
});

const ground = { loop: 768, snap: 24, bar: 384, key: { root: 0, minor: true } }, chords = [60, 63, 67].map((p) => ({ t: 0, d: 200, p, v: 80 })).concat([58, 62, 65].map((p) => ({ t: 380, d: 388, p, v: 90 })));
test("no tool ever leaves the block or loses its place", () => {
  for (const { tools: list } of tools.TOOLS) for (const t of list) for (const notes of [chords, chords.slice(0, 1), [{ t: 767, d: 1, p: 108, v: 127 }], [{ t: 0, d: 768, p: 21, v: 1 }]]) {
    const out = t.run(notes, ground); assert.ok(out.length, t.id);
    for (const n of out) assert.ok(Number.isInteger(n.t) && Number.isInteger(n.d) && n.t >= 0 && n.d >= 1 && n.t + n.d <= 768 && n.p >= 21 && n.p <= 108 && n.v >= 1 && n.v <= 127, `${t.id} ${JSON.stringify(n)}`);
  }
});
test("the tools do what they say", () => {
  const run = (id, notes = chords) => tools.TOOLS.flatMap((g) => g.tools).find((t) => t.id === id).run(notes, ground);
  assert.deepEqual(run("up").map((n) => n.p), chords.map((n) => n.p + 12)); assert.deepEqual(run("rise").slice(0, 4).map((n) => [n.t, n.p]), [[0, 60], [24, 63], [48, 67], [72, 60]]);
  assert.deepEqual(run("join").filter((n) => n.t === 0).map((n) => n.d), [380, 380, 380]); assert.ok(run("tidy").every((n) => n.t % 24 === 0));
  assert.deepEqual(run("key", [{ t: 0, d: 9, p: 61, v: 9 }]).map((n) => n.p), [60]);
  assert.deepEqual(tools.spread(3, 8).map(Number), [1, 0, 0, 1, 0, 0, 1, 0]); assert.equal(tools.evenRow(0, 5, 24, 768, 384).length, 10);
  assert.deepEqual(tools.settle([{ t: 0, d: 50, p: 60, v: 9 }, { t: 24, d: 9, p: 60, v: 9 }]).map((n) => n.d), [24, 9]);
});
test("new beats and new tunes always fit", () => {
  for (let i = 0; i < 300; i++) for (const meter of [6, 7, 8, 10]) { const bar = model.barOf({ meter }), g = { ...ground, bar, loop: bar * 4, key: { root: i % 12, minor: true, scale: model.SCALES[i % 16].id } }; for (const n of tools.newBeat(g)) assert.ok(n.t < g.loop && n.p < 10); const tune = tools.newTune(g, 48, 84); assert.ok(tune.length > 1); for (const n of tune) assert.ok(n.t + n.d <= g.loop && model.inKey(n.p, g.key)); }
});
test("another kind of bar keeps every block on its bar", () => { const p = model.remeter(starters.starter(0), 6); assert.equal(model.barsOf(p), 16); for (const l of p.layers) for (const x of l.parts) { assert.equal(x.at % 288, 0); assert.equal(x.loop % 288, 0); for (const n of x.notes) assert.ok(n.t + n.d <= x.loop); } });
test("another scale bends the tune and keeps it in key", () => { for (const s of model.SCALES.filter((x) => x.steps.length === 7)) for (let m = 60; m < 72; m++) if (model.inKey(m, { root: 0, minor: true })) assert.ok(model.inKey(model.rekey(m, { root: 0, minor: true }, { root: 5, minor: s.minor, scale: s.id }), { root: 5, minor: s.minor, scale: s.id }), `${s.id} ${m}`); });

test("notes go out as MIDI and come back the same", () => {
  const p = { ...starters.starter(1), swing: 0.5 }, b = midi(p, (l) => l.sound), f = readMidi(b); assert.ok(f); assert.equal(Math.round(f.bpm), p.bpm); assert.deepEqual(f.meter, [4, 4]);
  const got = fromMidi(b, model.empty(), true); assert.equal(got.layers.length, p.layers.length); assert.equal(got.piece.bpm, p.bpm);
  const at = (l) => [...model.notesIn(l, 0, model.barsOf(p) * 384)].map((n) => `${n.t}:${n.p}`).sort(); assert.deepEqual(at(got.layers[1]), at(p.layers[1]));
  const seven = { ...p, meter: 7 }; assert.deepEqual(readMidi(midi(seven, () => "x")).meter, [7, 8]);
});
test("a broken MIDI file is refused, not followed", () => { const b = midi(starters.starter(0), () => "x"); assert.equal(readMidi(new Uint8Array(9)), null); for (let i = 0; i < 2000; i++) { const c = b.slice(0, 1 + ((i * 37) % b.length)); c[(i * 71) % c.length] = i % 256; fromMidi(c, model.empty(), true); } });
test("a project file opens again, byte for byte", async () => { const data = Uint8Array.from({ length: 5000 }, (_, i) => i % 251), z = new Uint8Array(await zip([{ name: "piece.txt", data: new TextEncoder().encode("abc") }, { name: "sounds/s1", data }]).arrayBuffer()), all = unzip(z); assert.deepEqual([...all.keys()], ["piece.txt", "sounds/s1"]); assert.deepEqual(all.get("sounds/s1"), data); assert.equal(unzip(z.slice(0, 60)).size, 0); for (let i = 0; i < 500; i++) { const c = z.slice(); c[z.length - 1 - (i % 130)] = i % 256; unzip(c); } });

/* ---------- the helpers that write music ---------- */
const whole = (n) => Number.isInteger(n.t) && Number.isInteger(n.d) && n.t >= 0 && n.d >= 1 && n.p >= 0 && n.p <= 108 && n.v >= 1 && n.v <= 127, ends = (p) => Math.max(...p.layers.flatMap((l) => l.parts.map((x) => x.at + x.len))) / model.barOf(p);
test("every style writes a whole piece that holds together and can be saved", () => {
  for (const s of make.STYLES) for (let i = 0; i < 25; i++) {
    const p = make.compose(s); assert.equal(p.layers.length, 4, s.id); assert.ok(p.bpm >= s.bpm[0] && p.bpm <= s.bpm[1], s.id);
    for (const l of p.layers) for (const x of l.parts) { assert.ok(x.notes.length, `${s.id} ${l.sound}`); for (const n of x.notes) assert.ok(whole(n) && n.t < x.loop, `${s.id} ${l.sound} ${JSON.stringify(n)}`); }
    for (const n of p.layers[3].parts[0].notes) assert.ok(model.inKey(n.p, p), `${s.id}: the tune leaves its key`);
    assert.deepEqual(plain(recipe.decode(recipe.encode(p))), plain(p), s.id);
  }
});
test("a loop laid out as a song has every section, keeps its bars, and one change reaches every repeat", () => {
  for (const plan of make.PLANS) for (const was of [...make.STYLES.map((s) => make.compose(s)), ...Array.from({ length: 8 }, (_, i) => starters.starter(i))]) {
    const p = make.layOut(was, plan.id), links = new Map(); assert.equal(p.marks.length, plan.shape.length); assert.equal(ends(p), make.planBars(plan.id), plan.id); assert.equal(p.layers.length, was.layers.length);
    for (const l of p.layers) { const row = [...l.parts].sort((a, b) => a.at - b.at); row.forEach((x, i) => assert.ok(!i || row[i - 1].at + row[i - 1].len <= x.at, "blocks lie on each other")); for (const x of row) { assert.ok(x.at % 384 === 0 && x.len % 384 === 0); if (x.link) links.set(x.link, [...(links.get(x.link) ?? []), JSON.stringify(x.notes)]); } }
    for (const [, all] of links) { assert.ok(all.length > 1, "a link with nobody at the other end"); assert.equal(new Set(all).size, 1); }
    assert.ok(recipe.encode(p).length < recipe.LONGEST, plan.id); assert.deepEqual(plain(recipe.decode(recipe.encode(p))).marks, plain(p).marks);
  }
});
test("the bass follows the chords above it", () => {
  const key = { root: 0, minor: false }, above = make.chordsFor(key, { steps: [1, 6, 4, 5], hit: "held", full: false, long: 384 }), roots = [0, 9, 5, 7];
  for (const [walk] of make.WALKS) { const out = make.bassUnder(above, [0, 240, 384, 768, 1152], key, 1536, 384, walk, 28); assert.ok(out.length >= 4, walk); for (const n of out) assert.ok(whole(n) && n.t + n.d <= 1536 && n.p % 12 === roots[Math.floor(n.t / 384)], `${walk} ${JSON.stringify(n)}`); }
  assert.ok(make.bassUnder([], [], key, 1536, 384, "long", 28).every((n) => n.p % 12 === 0), "with no chords it stays on the home note");
});
test("a movement of the hand comes back with every repeat, and nothing else moves", () => {
  const was = [{ t: 0, v: 0.2 }, { t: 6000, v: 0.4 }], moved = Array.from({ length: 200 }, (_, i) => ({ t: 768 + i * 2, v: 0.5 + 0.4 * Math.sin(i / 20) })), out = make.weave(was, 0.5, moved, { at: 768, len: 1536, loop: 768 });
  assert.ok(out && out.length <= model.MOST_DOTS); assert.ok(out.every((d, i) => d.v >= 0 && d.v <= 1 && (!i || d.t > out[i - 1].t))); assert.deepEqual([out[0], out.at(-1)], [was[0], was[1]]);
  const first = out.filter((d) => d.t >= 768 && d.t < 1160), second = out.filter((d) => d.t >= 1536 && d.t < 1928); assert.ok(first.length > 2); assert.deepEqual(second.map((d) => [d.t - 768, d.v]), first.map((d) => [d.t, d.v]));
});

/* ---------- recording through a sound card ---------- */
const ramp = (from, n, c = 1) => ({ from, x: Array.from({ length: c }, (_, k) => Float32Array.from({ length: n }, (_, i) => (from + i) * (k ? -1 : 1))) });
test("a recording is cut to the exact sample, whatever pieces it arrived in", () => {
  const reel = [ramp(1000, 1024), ramp(2024, 1024), ramp(4072, 1024)], [x] = take.splice(reel, 1500, 3000);
  assert.equal(x.length, 3000); assert.equal(x[0], 1500); assert.equal(x[1547], 3047); assert.equal(x[1548], 0, "what never arrived is silence"); assert.equal(x[2572], 4072); assert.equal(x[2999], 4499);
  assert.equal(take.splice(reel, 500, 1000)[0][499], 0, "and so is the time before it began");
});
test("when the music was held up, that time is left out and the rest still lines up", () => {
  const [x] = take.splice([ramp(0, 1024), ramp(1024, 1024), ramp(2048, 1024)], 100, 2000, [{ at: 1100, by: 300 }]);
  assert.equal(x[999], 1099); assert.equal(x[1000], 1400); assert.equal(x[1999], 2399);
});
test("a guitar in one socket goes in the middle, and stereo stays stereo", () => {
  const one = Float32Array.from({ length: 4800 }, (_, i) => Math.sin(i / 7) * 0.4), two = Float32Array.from({ length: 4800 }, (_, i) => Math.sin(i / 11) * 0.4), none = new Float32Array(4800);
  assert.deepEqual(take.settleSides([one, none]), [one]); assert.deepEqual(take.settleSides([none, two]), [two]); assert.deepEqual(take.settleSides([one, one.slice()]), [one]); assert.equal(take.settleSides([one, two]).length, 2);
  assert.equal(take.burst([one]), false); assert.equal(take.burst([one.map((v) => Math.max(-1, Math.min(1, v * 9)))]), true);
});
test("the delay of a sound card is measured to a tenth of a millisecond, also in a noisy room", () => {
  const sr = 48000, y = take.chirp(sr), gap = Math.round(sr * 0.55), late = 5763; let seed = 7; const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.08;
  const x = Float32Array.from({ length: sr * 3.4 }, noise); for (let k = 0; k < 6; k++) y.forEach((v, i) => { x[k * gap + late + i] += v * 0.3; });
  const all = Array.from({ length: 6 }, (_, k) => take.lateness(x, y, k * gap, sr / 2)), v = take.agree(all, sr * 0.002);
  assert.ok(Math.abs(v - late) < 5, String(v)); assert.equal(take.agree(Array.from({ length: 6 }, (_, k) => take.lateness(Float32Array.from({ length: sr * 3.4 }, noise), y, k * gap, sr / 2)), sr * 0.002), null, "and silence is not mistaken for an answer");
});
test("a recording with several takes survives being saved, and knows its takes", () => {
  const p = starters.starter(0), spt = model.tickSeconds(p.bpm), first = 384 * spt, song = { file: "rabc123", name: "Recording 1", seconds: Math.round((first + 3 * 768 * spt) * 10) / 10, bpm: p.bpm, first: Math.round(first * 1000) / 1000, fit: true, voice: true, pass: 768 };
  p.layers.push(model.layer("song", "song", 3, [{ ...model.part(0, 1), at: 384, len: 768, from: Math.round((first + 768 * spt) * 1000) / 1000 }], { song }));
  const q = recipe.decode(recipe.encode(p)), l = q.layers.at(-1); assert.deepEqual(plain(l.song), plain(song)); const r = model.roundsOf(l.song); assert.equal(r.n, 3); assert.equal(model.roundAt(l.song, r, l.parts[0].from), 1); assert.ok(model.isTake(l));
  assert.equal(model.roundsOf({ ...song, pass: undefined }), null);
});
test("one channel makes a proper WAV half the size", () => { const x = new Float32Array(480).fill(0.5), a = wavBytes(x, null, 48000), b = wavBytes(x, x, 48000), v = new DataView(a.buffer); assert.equal(v.getUint16(22, true), 1); assert.equal(v.getUint32(28, true), 48000 * 3); assert.equal(a.length - 44, (b.length - 44) / 2); });
