/*
  THE CLOCK AND THE CAMERA
  Everything in the film is placed in beats, not seconds. 100 BPM is 0.6 s a
  beat, 8 bars and a tail make 20 s. A 33 1/3 record turns once every 1.8 s,
  which is three beats, so the record in the picture spins at its real speed
  and still lands on the music.
*/
export const W = 1080, H = 1920, FPS = 60, SECONDS = 20, FRAMES = FPS * SECONDS, BPM = 100, BEAT = 60 / BPM;
export const beatOf = (frame) => frame / FPS / BEAT;

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, k) => a + (b - a) * k;
/** Where b lies between two beats, from 0 to 1. */
export const span = (b, from, to) => clamp((b - from) / (to - from));
export const out = (k, p = 4) => 1 - (1 - k) ** p;
export const inn = (k, p = 3) => k ** p;
export const both = (k, p = 4) => (k < 0.5 ? (2 * k) ** p / 2 : 1 - (2 - 2 * k) ** p / 2);
/** The site's own curve, cubic-bezier(0.16, 1, 0.3, 1). */
export const expo = (k) => (k >= 1 ? 1 : 1 - 2 ** (-10 * k));
/** Goes a little past, then rests. */
export const spring = (k, bounce = 0.32) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 - Math.exp(-7 * k) * Math.cos(k * Math.PI * 2 * (1 + bounce)) * (1 - k * 0.15));
/** 1 on the beat, falling away after it. */
export const hit = (b, at, len = 1) => (b < at ? 0 : Math.exp((-(b - at) * 4) / len));

/* ---------- the record on film ---------- */
const FOCAL = 1593, HERO = { el: 32.2, az: 0, d: 3.39, x: 0, y: 0, z: 0 };
const mix = (a, b, k) => Object.fromEntries(Object.keys(a).map((n) => [n, lerp(a[n], b[n], k)]));
/** Centre and radius of the record seen from straight above, shared with the drawn rings that take over from it. */
export const TOP = { cx: 540, cy: 1120, r: 430 }, END = { cx: 540, cy: 960, r: 330 };
const above = (r) => FOCAL / r;
/** Where the camera is at a beat: angle up, angle round, distance, what it looks at, and where on the frame that lands. */
export function camera(b) {
  if (b < 18) {
    const macro = { el: 21, az: 26, d: 0.74, x: 0.5, y: 0, z: 0.42, cx: 540, cy: 1190, roll: -11 }, hero = { ...HERO, cx: 540, cy: 1040, roll: 0 }, top = { ...HERO, el: 90, d: above(TOP.r), cx: TOP.cx, cy: TOP.cy, roll: 0 };
    const slow = { ...macro, az: macro.az - (b - 3.5) * 5, x: macro.x - (b - 3.5) * 0.05 };
    const a = mix(slow, { ...hero, az: hero.az + (b - 6) * 2.2, d: hero.d - (b - 6) * 0.05 }, both(span(b, 4, 6), 3.2));
    return mix(a, top, both(span(b, 7.05, 8.25), 3));
  }
  const top = { ...HERO, el: 90, d: above(END.r), cx: END.cx, cy: END.cy, roll: 0 }, end = { ...HERO, el: 28, d: 3.62, cx: 552, cy: 586, az: 0, roll: 0 };
  return mix(top, { ...end, az: (b - 30.4) * 2.4, d: end.d - (b - 30.4) * 0.03 }, both(span(b, 27.9, 29.5), 2.6));
}
/** Degrees the arm is swung away, and how high it is lifted. 0 and 0: the needle is in the groove. */
export function arm(b) {
  if (b < 18) { const k = both(span(b, 4.4, 5.9), 3), off = both(span(b, 6.9, 7.8), 3); return { turn: lerp(-34, 0, k) - 46 * off, lift: 0.13 * (1 - both(span(b, 5.5, 6), 2)) + 0.12 * off }; }
  const k = both(span(b, 28.4, 29.8), 3); return { turn: lerp(-46, 0, k), lift: 0.13 * (1 - both(span(b, 29.5, 30), 2)) };
}
/** One turn every three beats. */
export const spin = (b) => (-Math.PI * 2 * b) / 3;
/** The light moves over the grooves, and gives a little with each beat. */
export const sweep = (b) => (b < 18 ? lerp(-62, 0, out(span(b, 3.4, 6.4), 2)) : lerp(-40, 0, out(span(b, 27.6, 30.5), 2.4))) + 3.2 * hit(b % 1, 0, 1.2);

/** The same lens as the 3D one, for drawing light on top of it. */
export function lens(c) {
  const rad = Math.PI / 180, el = c.el * rad, az = c.az * rad, ro = c.roll * rad;
  const back = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)], up = [-Math.sin(el) * Math.sin(az), Math.cos(el), -Math.sin(el) * Math.cos(az)], right = [Math.cos(az), 0, -Math.sin(az)];
  const pos = [c.x + back[0] * c.d, c.y + back[1] * c.d, c.z + back[2] * c.d], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return { pos, up, back, right, project(p) { const v = [p[0] - pos[0], p[1] - pos[1], p[2] - pos[2]], z = -dot(v, back), x = (dot(v, right) / z) * FOCAL, y = (-dot(v, up) / z) * FOCAL; return [c.cx + x * Math.cos(ro) - y * Math.sin(ro), c.cy + x * Math.sin(ro) + y * Math.cos(ro), z]; } };
}
export { FOCAL };
/** The frames the 3D record is on screen. */
export const PLATES = [[Math.floor(3.4 * BEAT * FPS), Math.ceil(8.5 * BEAT * FPS)], [Math.floor(27.7 * BEAT * FPS), FRAMES]];
