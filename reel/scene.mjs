/*
  THE PICTURE
  draw(b) paints the whole frame for one moment, b beats in. Nothing remembers
  the moment before, so any frame can be drawn on its own.

  One thing always turns into the next: bars become the name, the record's
  grooves become the price chart, one of those bars becomes a year of payments,
  what is saved floods the screen, the flood becomes the four steps, the play
  button becomes a year on a dial, and the dial becomes the record again.
*/
import { createCanvas, GlobalFonts, ImageData } from "@napi-rs/canvas";
import { existsSync, readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BEAT, END, FPS, H, TOP, W, both, camera, clamp, expo, hit, inn, lens, lerp, out, span, spring } from "./time.mjs";

const here = dirname(fileURLToPath(import.meta.url)), F = JSON.parse(readFileSync(join(here, "facts.json"), "utf8"));
const C = { ink: "#0d0d0f", ink2: "#151517", paper: "#fcfcfc", signal: "#eafa42", yellow: "#f2fb56", amber: "#fae65d", peach: "#fca272", orange: "#f79b34", lilac: "#b9b4cc", muted: "#a3a3a8", track: "#3a3a3d" }, M = 72, IN = W - M * 2;
const money = (n) => `$${n.toFixed(2)}`;
export const canvas = createCanvas(W, H); const x = canvas.getContext("2d");
export function fonts(dir) { for (const f of ["Geist300", "Geist400", "Geist500", "Geist600", "GeistMono500", "GeistMono700"]) if (!GlobalFonts.registerFromPath(join(dir, `${f}.ttf`), f)) throw new Error(`No font ${f}`); }

/* ---------- words ---------- */
const type = (f, size, ls = 0) => { x.font = `${size}px ${f}`; x.letterSpacing = `${(ls * size).toFixed(2)}px`; };
const wide = (t, f, size, ls) => { type(f, size, ls); return x.measureText(t).width; };
/** The sunrise, from the foot of a line of type to its top. */
const sunrise = (y, size) => { const g = x.createLinearGradient(0, y + size * 0.06, 0, y - size * 0.8); for (const [at, c] of [[0.0, C.peach], [0.24, C.amber], [0.44, C.yellow], [0.8, C.yellow], [1, C.lilac]]) g.addColorStop(at, c); return g; };
const inside = (l, t, w, h, f) => { x.save(); x.beginPath(); x.rect(l, t, w, h); x.clip(); f(); x.restore(); };
/** A line of type whose words come up from behind an edge, one after another, and leave the same way. */
function say(b, text, px, py, { f = "Geist300", size = 104, ls = -0.045, color = C.paper, at = 0, to = 99, gap = 0.12, len = 0.9, leave = 0.42, align = 0 } = {}) {
  if (b < at || b > to + 0.7) return; const words = text.split(" "), all = wide(text, f, size, ls), left = px - all * align;
  inside(left - size * 0.1, py - size * 0.98, all + size * 0.3, size * 1.28, () => { type(f, size, ls); x.fillStyle = color; words.forEach((word, i) => {
    const k = expo(span(b, at + i * gap, at + i * gap + len)), o = inn(span(b, to + i * 0.04, to + i * 0.04 + leave), 3), before = words.slice(0, i).join(" ") + (i ? " " : ""); x.fillText(word, left + (i ? x.measureText(before).width : 0), py + (1 - k) * size * 1.25 - o * size * 1.3); }); });
}
const fade = (a, f) => { if (a <= 0.002) return; x.save(); x.globalAlpha *= Math.min(1, a); f(); x.restore(); };
/** Where each character of a figure stands. A full point takes less room than a digit. */
const POINT = 0.56, cells = (t, step) => { let at = 0; const list = [...t].map((ch) => { const w = ch === "." ? step * POINT : step, l = at - (ch === "." ? (step - w) / 2 : 0); at += w; return l; }); return { list, all: at }; };
const figure = (t, size, ls = -0.07) => cells(t, size * (0.6 + ls)).all;
/** A figure that stands still. */
function sum(text, px, py, size, fill, align = 0, ls = -0.06) { const { list, all } = cells(text, size * (0.6 + ls)); type("GeistMono700", size, 0); x.fillStyle = fill; [...text].forEach((ch, i) => x.fillText(ch, px - all * align + list[i] + size * ls * 0.5, py)); }
/** From one figure to the next: only the digits that change turn over. */
function turn(from, to, k, left, py, size, fill, ls = -0.07) {
  type("GeistMono700", size, 0); x.fillStyle = fill; const n = to.length, a = from.padStart(n), { list } = cells(to, size * (0.6 + ls));
  for (let i = 0; i < n; i++) { const px = left + list[i] + size * ls * 0.5; if (a[i] === to[i]) x.fillText(to[i], px, py); else inside(px - size * 0.1, py - size * 0.86, size * 0.8, size * 1.02, () => { x.fillText(a[i], px, py - k * size); x.fillText(to[i], px, py + (1 - k) * size); }); }
}
/** Every digit spins like a counter and stops, left to right. */
function reel(text, b, at, len, left, py, size, fill, ls = -0.07) {
  if (b < at) return; type("GeistMono700", size, 0); x.fillStyle = fill; let nth = 0; const { list } = cells(text, size * (0.6 + ls));
  [...text].forEach((ch, i) => {
    const px = left + list[i] + size * ls * 0.5, from = at + i * 0.04, k = out(span(b, from, from + len), 4);
    if (!/\d/.test(ch)) return inside(px - size * 0.1, py - size * 0.86, size * 0.8, size * 1.1, () => x.fillText(ch, px, py + (1 - expo(span(b, from, from + 0.5))) * size * 1.1));
    const d = +ch, far = 7 + (nth++ % 3) * 3, p = d + far * (1 - k), base = Math.floor(p), rest = p - base; inside(px - size * 0.1, py - size * 0.86, size * 0.8, size * 1.02, () => { x.fillText(String(base % 10), px, py - rest * size); x.fillText(String((base + 1) % 10), px, py + (1 - rest) * size); });
  });
}

/* ---------- the site's own surfaces ---------- */
const RAMP = [[0, 150, 170, 84], [0.1, 134, 142, 78], [0.2, 124, 108, 68], [0.31, 92, 68, 51], [0.41, 44, 36, 32], [0.5, 17, 17, 18], [1, 13, 13, 15]];
const noise = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };
/** The mosaic of light from the top left corner. `size` is how far it reaches. */
function glow(b, size) {
  if (size <= 0.01) return; const cell = 38, reach = 1 / size, t = b * 0.6, w = W * 1.15, h = H * 0.92; x.save(); x.translate(W / 2, H / 2); x.rotate(0.105); x.translate(-W / 2, -H / 2);
  for (let i = -6; i < W / cell + 6; i++) for (let j = -6; j < H / cell + 4; j++) {
    const u = ((i + 0.5) * cell) / w, v = ((j + 0.5) * cell) / h, at = clamp(((u + v) / 2 + Math.sin((u - v) * 4.2 + t * 0.5) * 0.022 + Math.sin((u - v) * 9.1 - t * 0.3) * 0.01) * reach + (reach - 1) * 0.12); if (at > 0.56) continue;
    let n = 1; while (RAMP[n][0] < at) n++; const p = RAMP[n - 1], q = RAMP[n], k = (at - p[0]) / (q[0] - p[0]), z = 0.92 + noise(i, j) * 0.13 + 0.05 * Math.sin(b * 2.1 + noise(j, i) * 9); x.fillStyle = `rgb(${[1, 2, 3].map((c) => clamp(lerp(p[c], q[c], k) * z, 0, 255) | 0).join(",")})`; x.fillRect(i * cell, j * cell, cell + 0.7, cell + 0.7);
  }
  x.restore();
}
/** Three rules and the white nodes where they meet the edge. */
function rules(b, at, to, a = 0.13) {
  const k = both(span(b, at, at + 1.2), 3), o = span(b, to, to + 0.4); if (k <= 0 || o >= 1) return;
  [0.204, 0.499, 0.796].forEach((p, i) => { const px = Math.round(W * p) + 0.5, e = clamp(k * 1.3 - i * 0.15); x.fillStyle = `rgba(255,255,255,${a * (1 - o)})`; x.fillRect(px - 1, 0, 2, H * e); fade((1 - o) * e, () => { x.fillStyle = C.paper; x.fillRect(px - 8, 0, 16, 12); x.fillRect(px - 8, H - 12, 16, 12); }); });
}
let film = null, art = null, soft = null;
/** One frame of the 3D record, or nothing if it wasn't on screen then. */
export function plate(dir, frame) {
  const f = join(dir, `${frame}.z`); film = null; if (!existsSync(f)) return; const px = inflateSync(readFileSync(f)), im = new Uint8ClampedArray(px.length);
  for (let i = 0; i < px.length; i += 4) { const a = px[i + 3]; if (!a) continue; const k = 255 / a; im[i] = px[i] * k; im[i + 1] = px[i + 1] * k; im[i + 2] = px[i + 2] * k; im[i + 3] = a; }
  art ??= createCanvas(W, H); soft ??= createCanvas(W / 4, H / 4); const y = art.getContext("2d"), z = soft.getContext("2d"); y.putImageData(new ImageData(im, W, H), 0, 0); film = art;
  // The bright parts, small and soft, to lay over themselves: how a lens sees light.
  z.globalCompositeOperation = "copy"; z.filter = "blur(9px)"; z.drawImage(art, 0, 0, W / 4, H / 4); z.filter = "none"; z.globalCompositeOperation = "multiply"; z.drawImage(soft, 0, 0); z.globalCompositeOperation = "source-over";
}
function record(a, bloom = 0.6) { if (!film || a <= 0) return; x.save(); x.globalAlpha = a; x.drawImage(film, 0, 0); x.globalCompositeOperation = "lighter"; x.globalAlpha = a * bloom; x.imageSmoothingQuality = "high"; x.drawImage(soft, 0, 0, W, H); x.restore(); }
// Where the two rays of light lie on the table, read off the shop's own picture of the record.
const SITE = lens({ el: 32.19, az: 0, d: 3.39, x: 0, y: 0, z: 0, cx: 0, cy: 0, roll: 0 }), ground = (u, v) => { const f = 380 / Math.tan((39.33 / 2) * (Math.PI / 180)), d = [0, 1, 2].map((i) => SITE.right[i] * u - SITE.up[i] * v - SITE.back[i] * f), k = (0.01 - SITE.pos[1]) / d[1]; return SITE.pos.map((p, i) => p + d[i] * k); };
const RAYS = [[ground(177, -178), ground(-95, 108), [247, 156, 51], [255, 255, 180], 0.9], [ground(100, 48), ground(382, 222), [242, 251, 86], [140, 210, 180], 0.5]];
function rays(b, power) {
  if (power <= 0.01) return; const l = lens(camera(b)); x.save(); x.globalCompositeOperation = "lighter";
  for (const [p, q, c1, c2, a] of RAYS) {
    const [ax, ay] = l.project(p), [bx, by] = l.project(q), len = Math.hypot(bx - ax, by - ay), grow = 1 + (power - 1) * 0.35, g = x.createLinearGradient(0, 0, len, 0), on = (c, al) => `rgba(${c.join(",")},${al})`; x.save(); x.translate(ax, ay); x.rotate(Math.atan2(by - ay, bx - ax)); x.translate(len / 2, 0); x.scale(grow, 1); x.translate(-len / 2, 0);
    g.addColorStop(0, on(c1, 0)); g.addColorStop(0.12, on(c1, 0.9)); g.addColorStop(0.45, on(c2, 1)); g.addColorStop(0.8, on(c2, 0.9)); g.addColorStop(1, on(c2, 0)); x.fillStyle = g; for (const [h, s] of [[30, 0.05], [20, 0.07], [13, 0.1], [8, 0.16], [4, 0.26], [1.4, 0.9]]) { x.globalAlpha = clamp(a * s * power); x.beginPath(); x.ellipse(len / 2, 0, len / 2, h * (0.7 + 0.3 * power), 0, 0, 7); x.fill(); } x.restore();
  }
  x.restore();
}
/** The name in the corner of every scene, as on every page of the shop. */
function corner(b, at, to, color = C.paper) { fade(Math.min(span(b, at, at + 0.2), 1 - span(b, to, to + 0.2)), () => { type("GeistMono700", 62, -0.07); x.fillStyle = color; x.fillText(F.brand ?? "Dhun", M, 236); }); }

/* ---------- 1. the name, beats 0 to 4 ---------- */
const NAME = "Dhun", BIG = 446, TIGHT = -0.075, ADV = BIG * (0.6 + TIGHT), nameLeft = M - BIG * 0.045;
function name(b) {
  if (b > 4.6) return; const y = 1130, away = both(span(b, 3.45, 4.25), 3), tall = [1010, 620, 830, 470], live = [0.9, 1.3, 0.7, 1.7];
  // As the name leaves, it shrinks into the corner, where it stays.
  x.save(); const s = lerp(1, 62 / BIG, away); x.translate(lerp(0, M - nameLeft * (62 / BIG) - 3, away), lerp(0, 236 - y * (62 / BIG), away)); x.scale(s, s);
  [...NAME].forEach((ch, i) => {
    const px = nameLeft + i * ADV, at = 1 + i * 0.25, up = spring(span(b, -0.12 + i * 0.05, 0.95 + i * 0.05), 0.2), k = spring(span(b, at, at + 0.75), 0.18), pulse = 1 + 0.16 * hit(b, 0.5, 0.7) * Math.sin(live[i] * 3) + 0.05 * Math.sin(b * 9 * live[i] + i), h = lerp(tall[i] * up * pulse, BIG * 0.7, k), seen = span(b, at + 0.06, at + 0.26);
    fade(1 - seen, () => { const g = x.createLinearGradient(0, y, 0, y - Math.max(h, 10)); for (const [p, c] of [[0, C.peach], [0.22, C.amber], [0.42, C.yellow], [0.8, C.yellow], [1, C.lilac]]) g.addColorStop(p, c); x.fillStyle = g; x.fillRect(px + BIG * 0.05, y - h, ADV - BIG * 0.05, h); });
    fade(seen, () => { type("GeistMono700", BIG, 0); x.fillStyle = sunrise(y, BIG); x.fillText(ch, px, y + (1 - k) * 60 * (1 - seen)); if (away > 0) fade(away, () => { x.fillStyle = C.paper; x.fillText(ch, px, y); }); });
  });
  x.restore();
  say(b, "Hindi for tune.", M, 1290, { size: 92, at: 2, to: 3.4, gap: 0.14 });
}

/* ---------- 2. what it is, beats 4 to 8 ---------- */
function offer(b) {
  if (b < 4 || b > 8.6) return;
  say(b, "Spotify Premium,", M, 420, { size: 122, at: 4.5, to: 7.35, gap: 0.25 }); say(b, "at India's price.", M, 552, { size: 122, at: 5.75, to: 7.45, gap: 0.125 });
  F.plans.forEach((p, i) => { const at = 6 + i * 0.25, y = 1478 + i * 78, k = expo(span(b, at, at + 0.9)), o = inn(span(b, 7.1 + i * 0.04, 7.42 + i * 0.04), 2); if (b < at || o >= 1) return; fade(1 - o, () => { x.fillStyle = "rgba(255,255,255,.26)"; x.fillRect(M, y - 54, IN * k, 2); inside(M, y - 50, IN, 70, () => { type("Geist400", 44, -0.02); x.fillStyle = C.paper; x.fillText(p.label, M, y + (1 - k) * 66); x.textAlign = "right"; x.fillText(money(p.usd), W - M, y + (1 - k) * 66); x.textAlign = "left"; }); }); });
}

/* ---------- 3. why it costs less, beats 8 to 12 ---------- */
const ROWS = F.rows, ROW = (i) => 770 + i * 76, THICK = 58, SCALE = 700 / ROWS[0].usd, HOME = ROWS.findIndex((r) => r.code === "US"), LAST = ROWS.length - 1;
/** A groove that straightens: a line of any length, bent by `bend` turns. */
function bent(px, py, heading, len, bend, thick, color) {
  x.beginPath(); const n = 72, k = (bend * Math.PI * 2) / n; let a = heading + k / 2, X = px, Y = py; x.moveTo(X, Y); for (let i = 0; i < n; i++) { X += (Math.cos(a) * len) / n; Y += (Math.sin(a) * len) / n; a += k; x.lineTo(X, Y); } x.strokeStyle = color; x.lineWidth = thick; x.lineCap = "butt"; x.lineJoin = "round"; x.stroke();
}
function chart(b) {
  if (b < 7.9 || b > 12.9) return;
  say(b, "Same Spotify.", M, 400, { at: 8, to: 11.6, gap: 0.2 }); say(b, "Your country", M, 508, { at: 8.75, to: 11.65, gap: 0.12 }); say(b, "sets the price.", M, 616, { at: 9, to: 11.7, gap: 0.12 });
  // The record sinks as its grooves are pulled out of it, so it is never in front of the rows.
  const cy = lerp(TOP.cy, 1640, both(span(b, 8.2, 10.7), 1.6));
  ROWS.forEach((r, i) => {
    const last = i === LAST, home = i === HOME, at = last ? 10.3 : 8.25 + i * 0.25, u = both(span(b, at, at + 0.85), 3), born = span(b, 8.0, 8.35), rad = TOP.r * lerp(0.965, 0.44, i / (LAST - 1)), y = ROW(i), len = r.usd * SCALE, gone = home ? 0 : inn(span(b, 11.5 + (last ? 0.2 : Math.abs(i - HOME) * 0.04), 11.95 + Math.abs(i - HOME) * 0.03), 2), dim = home || last ? 0 : span(b, 10.95, 11.2) * 0.55; if (gone >= 1) return;
    if (last) {
      // The label in the middle of the record is where the price is lowest. It drops out and becomes India's row.
      const rr = TOP.r * 0.33, w = lerp(rr * 2, len, u), h = lerp(rr * 2, THICK, u), px = lerp(TOP.cx - rr, M, u), py = lerp(cy, y, u) - Math.sin(u * Math.PI) * 30; if (b < 8.02) return; fade(born * (1 - gone), () => { x.fillStyle = C.signal; x.beginPath(); x.roundRect(px, py - h / 2, w, h, lerp(rr, 0, out(u, 2))); x.fill(); fade(1 - u * 1.6, () => { x.strokeStyle = "rgba(20,22,8,.45)"; x.lineWidth = 3; x.beginPath(); x.arc(TOP.cx, py, rr * 0.93, 0, 7); x.stroke(); x.fillStyle = C.ink; x.beginPath(); x.arc(TOP.cx, py, 9, 0, 7); x.fill(); }); });
    } else {
      if (home && b >= 11.7) return; const sx = lerp(TOP.cx - rad, M, u), sy = lerp(cy, y, u), full = lerp(rad * Math.PI * 2, len, u); fade(born * (1 - gone) * (1 - dim), () => bent(sx, sy, lerp(-Math.PI / 2, 0, u), full * (1 - gone), 1 - u, lerp(3, THICK, u ** 4), lerpColor([150, 146, 168], [185, 180, 204], u)));
    }
    const s = expo(span(b, at + 0.5, at + 0.95)); if (s <= 0) return; const end = M + len, a = s * (1 - gone) * (1 - dim), base = y + 11;
    fade(a, () => { type("Geist500", 32, -0.02); if (last) { type("Geist600", 38, -0.02); x.fillStyle = C.signal; x.fillText(r.name, end + 22 + (1 - s) * 30, base + 2); const w = x.measureText(r.name).width; sum(money(r.usd), end + 42 + w + (1 - s) * 30, base + 4, 46, C.signal); } else { inside(M, y - THICK / 2, len, THICK, () => { x.fillStyle = C.ink; x.fillText(r.name, M + 20 - (1 - s) * 40, base); }); sum(money(r.usd * lerp(0.6, 1, s)), end + 20, base + 2, 37, home ? C.paper : C.lilac); } });
  });
  fade(Math.min(span(b, 10.9, 11.1), 1 - span(b, 11.55, 11.8)), () => { type("Geist400", 27, -0.01); x.fillStyle = C.muted; x.fillText(`Spotify's one-person plan, each month, in US dollars. ${F.checked}.`, M, 1618); });
}
const lerpColor = (a, c, k) => `rgb(${a.map((v, i) => lerp(v, c[i], k) | 0).join(",")})`;

/* ---------- 4. a year at home, beats 12 to 16 ---------- */
const BASE = 1560, STEP = 70, SLAB = 62, TOPS = BASE - 12 * STEP, slabAt = (i) => (i ? 12 + i * 0.25 : 11.7);
function tower(b) {
  if (b < 11.7 || b > 20.2) return; const { months, month, home } = F;
  say(b, "A year at home", M, 400, { at: 12.1, to: 15.55, gap: 0.13 });
  // Before the drop it crouches. On the drop it is pressed to the left, into one solid column.
  const press = expo(span(b, 16, 16.8)), crouch = both(span(b, 15.1, 15.9), 2) * (1 - press), w = lerp(IN, 292, press), squash = 1 - 0.035 * crouch, out_ = span(b, 17.5, 17.72); if (out_ >= 1) return;
  for (let i = 0; i < months; i++) {
    const at = slabAt(i); if (b < at - 0.22) continue; const k = i ? expo(span(b, at - 0.22, at + 0.34)) : 1, y = BASE - (i + 1) * STEP * squash, h = lerp(SLAB * squash, STEP + 0.6, press), flash = hit(b, at, 0.5) * (i ? 1 : 0.4); let px = M, ww = w, yy = y;
    if (!i) { const m = both(span(b, 11.7, 12.1), 3), r = ROWS[HOME]; yy = lerp(ROW(HOME) - THICK / 2, y, m); ww = lerp(r.usd * SCALE, w, m); }
    const side = i % 2 ? 1 : -1; px += (1 - k) * side * W * 1.02;
    fade(1 - out_, () => { x.fillStyle = lerpColor([185, 180, 204], [252, 252, 252], flash * 0.75); x.fillRect(px, yy, ww, h); const t = (1 - press) * (i ? 1 : span(b, 11.95, 12.1)); if (!i) fade(1 - span(b, 11.72, 11.86), () => { type("Geist500", 32, -0.02); x.fillStyle = C.ink; x.fillText(ROWS[HOME].name, px + 20, yy + 40); }); fade(t, () => { type("Geist500", 32, -0.02); x.fillStyle = C.ink; x.fillText(`Month ${i + 1}`, px + 22, yy + 42); sum(money(month), px + ww - 22, yy + 42, 33, C.ink, 1); }); });
  }
  let n = 1, high = 1; while (n < months && b >= slabAt(n) - 0.04) n++; for (let i = 1; i < months; i++) high += both(span(b, slabAt(i) - 0.3, slabAt(i) + 0.02), 2);
  const k = expo(clamp((b - slabAt(n - 1) + 0.04) / 0.24)), size = 226, pop = 1 + 0.05 * hit(b, 14.75, 0.8), small = lerp(1, 78 / size, press), y = lerp(BASE - STEP * squash * high - 44, TOPS - 40, press);
  if (b >= 12) { x.save(); x.translate(lerp(M - 12, M, press), y + (1 - expo(span(b, 12.05, 12.5))) * 80); x.scale(small * pop, small * pop); const to = money(month * n), from = n > 1 ? money(month * (n - 1)) : to; fade(span(b, 12.05, 12.25) * (1 - out_), () => turn(from, to, k, 0, 0, size, C.lilac)); x.restore(); }
  fade(span(b, 16.2, 16.5) * (1 - out_), () => { type("Geist400", 34, -0.02); x.fillStyle = C.muted; x.fillText("At home", M, BASE + 56); });
}

/* ---------- 5. the same year with Dhun, beats 16 to 20 ---------- */
const PX = 396, PW = W - M - PX, TALL = BASE - TOPS, LOW = (TALL * F.here) / F.home;
/** What is left over, as a shape: it fills the gap, floods the screen, then shuts to the size of the steps. */
function flood(b) {
  if (b < 17 || b >= 20) return null; const up = both(span(b, 17, 17.5), 3), all = both(span(b, 17.46, 17.88), 4), shut = both(span(b, 19.66, 20), 3), top = BASE - LOW - (TALL - LOW) * up, box = { l: lerp(PX, 0, all), t: lerp(top, 0, all), r: lerp(PX + PW, W, all), b: lerp(BASE - LOW, H, all) }, to = CARD;
  return { l: lerp(box.l, to.l, shut), t: lerp(box.t, to.t, shut), r: lerp(box.r, to.r, shut), b: lerp(box.b, to.b, shut), all, shut };
}
function saving(b) {
  if (b < 15.84 || b >= 20) return; const under = 1 - span(b, 17.55, 17.75), price = (fill) => reel(money(F.here), b, 15.98, 0.62, PX + 16, BASE - LOW - 44, 188, fill);
  if (under > 0) {
    say(b, "The same year", M, 400, { at: 16.02, to: 17.3, gap: 0.1 }); say(b, "with Dhun", M, 508, { at: 16.22, to: 17.34, gap: 0.12 });
    const fall = clamp((b - 15.84) / 0.16), y = lerp(-200, BASE - LOW, inn(fall, 2)), sq = 0.32 * hit(b, 16, 0.35) * Math.cos((b - 16) * 26), h = LOW * (b < 16 ? 1.25 : 1 - sq); fade(under, () => {
      x.strokeStyle = "rgba(185,180,204,.45)"; x.lineWidth = 2; x.setLineDash([10, 12]); const line = expo(span(b, 16.6, 17.3)); x.beginPath(); x.moveTo(PX - 32, TOPS + 1); x.lineTo(PX - 32 + (PW + 32) * line, TOPS + 1); x.stroke(); x.setLineDash([]);
      const g = x.createLinearGradient(0, BASE, 0, BASE - LOW); g.addColorStop(0, C.peach); g.addColorStop(0.45, C.amber); g.addColorStop(1, C.yellow); x.fillStyle = g; x.fillRect(PX, y + LOW - h, PW, h);
      price(sunrise(BASE - LOW - 44, 188)); fade(span(b, 16.3, 16.6), () => { type("Geist400", 34, -0.02); x.fillStyle = C.muted; x.fillText("With Dhun", PX, BASE + 56); }); });
  }
  const f = flood(b); if (!f) return; x.fillStyle = C.signal; x.fillRect(f.l, f.t, f.r - f.l, f.b - f.t);
  // The price stays readable as the colour climbs past it.
  if (b < 17.8) { x.save(); x.beginPath(); x.rect(f.l, f.t, f.r - f.l, f.b - f.t); x.clip(); fade(1 - span(b, 17.48, 17.62), () => price(C.ink)); x.restore(); } if (b < 17.5) return;
  x.save(); x.beginPath(); x.rect(f.l, f.t, f.r - f.l, f.b - f.t); x.clip();
  // Dots that thin out towards the figure, as on the shop's own pages.
  const dots = out(span(b, 17.7, 19.2), 2) * (1 - span(b, 19.5, 19.7)); if (dots > 0) { x.fillStyle = "rgba(13,13,15,.9)"; for (let j = 0; j < 20; j++) for (let i = 0; i < 28; i++) { const d = (i + j * 0.55) / 34, s = clamp(1.15 * dots - d) * 15 * (0.75 + 0.25 * Math.sin(b * 5 + i * 0.6 - j * 0.4)); if (s > 0.6) x.fillRect(W - 20 - i * 40 - s / 2, H - 20 - j * 40 - s / 2, s, s); } }
  say(b, "You save", M, 640, { size: 150, color: C.ink, at: 17.56, to: 19.42, gap: 0.1 }); const off = inn(span(b, 19.46, 19.72), 2); fade(1 - off, () => reel(money(F.saved), b, 17.58, 0.7, M - 14, 900 - off * 60, 266, C.ink));
  fade(1 - span(b, 19.45, 19.62), () => { const k = expo(span(b, 18, 18.6)); if (k > 0) { x.fillStyle = C.ink; x.fillRect(M, 962, IN * k, 4); } });
  say(b, `${money(F.home)} − ${money(F.here)}`, M, 1046, { f: "GeistMono500", size: 50, ls: -0.05, color: C.ink, at: 18, to: 19.3, gap: 0.08 }); say(b, `${F.percent}% less`, W - M, 1046, { f: "Geist600", size: 54, ls: -0.03, color: C.ink, at: 18.5, to: 19.32, gap: 0.08, align: 1 }); x.restore();
}

/* ---------- 6. how it goes, beats 20 to 24 ---------- */
const MID = { x: 540, y: 960 }, CARD = { l: 270, r: 810, t: 780, b: 1140 }, STEPS = ["Choose how long.", "Pay once.", "Check your email.", "Press play."];
const path = (p) => { x.beginPath(); p.forEach(([a, c], i) => (i ? x.lineTo(a, c) : x.moveTo(a, c))); x.closePath(); };
function steps(b) {
  if (b < 20 || b > 24.7) return;
  STEPS.forEach((t, i) => say(b, t, M, 400, { at: 20 + i, to: i < 3 ? 20.76 + i : 23.6, gap: 0.08, len: 0.5, leave: 0.24 }));
  // Four marks count along.
  const mark = span(b, 20, 20.3) * (1 - span(b, 23.6, 23.85)); fade(mark, () => { for (let i = 0; i < 4; i++) { const w = (IN - 48) / 4, px = M + i * (w + 16); x.fillStyle = C.track; x.fillRect(px, 466, w, 6); x.fillStyle = C.signal; x.fillRect(px, 466, w * out(span(b, 20 + i, 20.9 + i), 3), 6); } });
  const beat = (n) => 1 + 0.055 * hit(b, n, 0.6), z = [20, 21, 22, 23].reduce((a, n) => a * (b >= n ? beat(n) : 1), 1), { l, r, t, b: d } = CARD, w = r - l, h = d - t; x.save(); x.translate(MID.x, MID.y); x.scale(z, z); x.translate(-MID.x, -MID.y);
  if (b < 21) {
    // Twelve months: one, three, or all of them.
    const part = both(span(b, 20.0, 20.22), 3), join = both(span(b, 20.8, 21), 3), g = 14 * part * (1 - join), cw = (w - g * 3) / 4, ch = (h - g * 2) / 3; for (let i = 0; i < 12; i++) { const c = i % 4, q = Math.floor(i / 4), lit = b < 20.2 ? 1 : i < 1 || (b >= 20.5 && i < 3) || (b >= 20.75 && i < 12) ? 1 : 0, since = i < 1 ? 20.2 : i < 3 ? 20.5 : 20.75, on = lit ? (b < 20.2 ? 1 : clamp((b - since) / 0.06 + (i < 1 ? 1 : 0))) : 1 - clamp((b - 20.2) / 0.08); x.fillStyle = lerpColor([42, 42, 45], [234, 250, 66], on); const s = lit && b >= 20.2 ? 1 + 0.12 * hit(b, since, 0.4) : 1; x.fillRect(l + c * (cw + g) + (cw * (1 - s)) / 2, t + q * (ch + g) + (ch * (1 - s)) / 2, cw * s + (g < 0.5 ? 0.8 : 0), ch * s + (g < 0.5 ? 0.8 : 0)); }
  } else if (b < 22) {
    const k = expo(span(b, 21, 21.4)), o = 1 - span(b, 21.8, 21.98); x.fillStyle = C.signal; x.fillRect(l, t, w, h); inside(l, t, w, h, () => fade(o, () => { x.fillStyle = C.ink; x.fillRect(l, t + 52, w * k, 62); sum(money(F.here), l + 32, d - 40 + (1 - k) * 90, 84, C.ink, 0, -0.07); x.strokeStyle = C.ink; x.lineWidth = 7; const c = expo(span(b, 21.25, 21.6)); x.beginPath(); x.moveTo(r - 104, d - 66); x.lineTo(r - 104 + 22 * clamp(c * 2), d - 66 + 22 * clamp(c * 2)); if (c > 0.5) x.lineTo(r - 82 + 46 * (c * 2 - 1), d - 44 - 50 * (c * 2 - 1)); if (c > 0) x.stroke(); }));
    const p = span(b, 21.22, 21.9); fade((1 - p) * 0.8, () => { x.strokeStyle = C.signal; x.lineWidth = 4 * (1 - p) + 1; const e = out(p, 3) * 110; if (p > 0) x.strokeRect(l - e, t - e, w + e * 2, h + e * 2); });
  } else {
    // The envelope folds into a play button.
    const k = both(span(b, 22.82, 23.08), 3), flap = expo(span(b, 22, 22.45)), tri = [[l + 118, t - 26], [r - 42, MID.y], [r - 42, MID.y], [l + 118, d + 26]], box = [[l, t], [r, t], [r, d], [l, d]], press = b >= 23 ? 1 - 0.14 * Math.sin(clamp((b - 23.42) / 0.3) * Math.PI) : 1, fly = both(span(b, 23.6, 24.05), 3); x.save(); x.translate(MID.x, MID.y); x.scale(press * (1 - fly), press * (1 - fly)); x.translate(-MID.x, -MID.y);
    x.fillStyle = C.signal; path(box.map((p, i) => [lerp(p[0], tri[i][0], k), lerp(p[1], tri[i][1], k)])); x.fill();
    fade(1 - k * 3, () => { x.strokeStyle = C.ink; x.lineWidth = 7; x.lineJoin = "miter"; x.beginPath(); const dip = lerp(t, MID.y + 34, flap); x.moveTo(l + 4, t + 4); x.lineTo(MID.x, dip); x.lineTo(r - 4, t + 4); x.stroke(); const s = spring(span(b, 22.25, 22.85), 0.3) * 62; x.fillStyle = C.paper; x.fillRect(r - s / 2, t - s / 2, s, s); if (s > 50) { type("GeistMono700", 40); x.textAlign = "center"; x.fillStyle = C.ink; x.fillText("1", r, t + 14); x.textAlign = "left"; } }); x.restore();
  }
  x.restore();
}

/* ---------- 7. where it differs, beats 24 to 28 ---------- */
/** How far on its way back the nth unplayed month is. */
const home7 = (b, n) => both(span(b, 26.3 + n * 0.11, 26.72 + n * 0.11), 3);
function dial(b) {
  if (b < 23.45 || b > 28.7) return; const { cx, cy, r } = END, n = 12, thick = 78, open = out(span(b, 23.5, 24.2), 4), shut = both(span(b, 27.65, 28.1), 3), R = lerp(120, r - thick / 2, open), one = (Math.PI * 2) / n, gap = 0.045 * (1 - shut);
  say(b, "It never renews.", M, 400, { at: 24, to: 25.55, gap: 0.14 }); say(b, "Stops early?", M, 400, { at: 26, to: 27.5, gap: 0.12 }); say(b, "The rest comes back.", M, 508, { at: 26.35, to: 27.5, gap: 0.09 });
  // All twelve play and it simply ends. Then the same year again, stopped after five.
  const first = clamp((b - 24) / 1.25) * n, back = both(span(b, 25.72, 26.05), 3), played = b < 25.7 ? first : lerp(n, 5, back), head = -Math.PI / 2 + (played / n) * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + i * one, on = clamp(played - i), fly = i >= 5 ? home7(b, i - 5) : 0;
    const ring = fly > 0 ? 0 : 1; x.lineWidth = lerp(lerp(8, thick, open), 4, shut); x.strokeStyle = fly > 0 ? "#232326" : C.track; fade(open * (1 - shut), () => { x.beginPath(); x.arc(cx, cy, lerp(R, r, shut), a + gap / 2, a + one - gap / 2); x.stroke(); }); if (on > 0 && ring) fade(open * (1 - span(b, 27.95, 28.15)), () => { x.strokeStyle = C.signal; x.beginPath(); x.arc(cx, cy, lerp(R, r, shut), a + gap / 2, a + gap / 2 + (one - gap) * on); x.stroke(); });
  }
  for (let i = 5; i < n; i++) { const a = -Math.PI / 2 + i * one, fly = home7(b, i - 5); if (fly > 0 && fly < 1.01) { // This month goes back to whoever paid for it.
      const k = i - 5, m = a + one / 2, sx = cx + Math.cos(m) * R, sy = cy + Math.sin(m) * R, w = (IN - 6 * 12) / 7, tx = M + k * (w + 12) + w / 2, ty = 1452, px = lerp(sx, tx, fly), py = lerp(sy, ty, fly) - Math.sin(fly * Math.PI) * 60; fade(1 - span(b, 27.58 + k * 0.015, 27.78 + k * 0.015), () => { x.save(); x.translate(px, py); x.rotate(lerp(m + Math.PI / 2, 0, fly)); x.fillStyle = C.paper; const ww = lerp(130, w, fly), hh = lerp(thick, 96, fly); x.fillRect(-ww / 2, -hh / 2, ww, hh); fade(fly * 2 - 1, () => { type("GeistMono700", 44, -0.06); x.fillStyle = C.ink; x.textAlign = "center"; x.fillText(String(i + 1), 0, 15); x.textAlign = "left"; }); x.restore(); });
    } }
  const hand = open * (1 - shut); fade(hand, () => { x.save(); x.translate(cx, cy); x.rotate(head); x.fillStyle = C.paper; x.fillRect(R - thick / 2 - 14, -3, thick + 28, 6); x.fillRect(R + thick / 2 + 8, -11, 22, 22); x.restore(); });
  const num = Math.round(played), two = b >= 25.7; fade(hand * span(b, 23.95, 24.15), () => { x.textAlign = "center"; type("GeistMono700", 190, -0.07); x.fillStyle = C.paper; x.fillText(String(two ? num : Math.floor(first + 0.001)), cx - 6, cy + 44); type("Geist400", 38, -0.02); x.fillStyle = C.muted; x.fillText(two ? "months played" : first >= n ? "months, then it ends" : "months", cx, cy + 104); x.textAlign = "left"; });
  const got = clamp((b - 26.66) / 0.77) * 7; fade(span(b, 26.6, 26.75) * (1 - span(b, 27.58, 27.78)), () => { type("Geist400", 38, -0.02); x.fillStyle = C.paper; x.fillText(`${Math.min(7, Math.floor(got) + 1)} months back to you`, M, 1370); });
}

/* ---------- 8. the name again, beats 28 to the end ---------- */
function close(b) {
  if (b < 28.4) return; const y = 1180;
  [...NAME].forEach((ch, i) => { const at = 29 + i * 0.25, k = spring(span(b, at, at + 0.7), 0.16); if (b < at) return; const px = nameLeft + i * ADV; inside(px - 20, y - BIG * 0.8, ADV + 60, BIG * 0.9, () => { type("GeistMono700", BIG, 0); x.fillStyle = sunrise(y, BIG); x.fillText(ch, px, y + (1 - k) * BIG * 0.95); }); });
  say(b, "Spotify Premium, for less", M, 1310, { size: 80, at: 30, gap: 0.1 }); say(b, "than you pay at home.", M, 1398, { size: 80, at: 30.4, gap: 0.1 });
  const k = expo(span(b, 31, 31.6)), p = 1 + 0.018 * hit(b, 32, 0.8); if (k > 0) { x.save(); x.translate(W / 2, 1510); x.scale(p, p); x.translate(-W / 2, -1510); x.fillStyle = C.paper; x.fillRect(M, 1452, IN * k, 116); inside(M, 1452, IN * k, 116, () => { type("Geist600", 44, -0.025); x.fillStyle = C.ink; x.fillText("Get 12 months", M + 36, 1526); x.textAlign = "right"; x.fillText(money(F.here), W - M - 36, 1526); x.textAlign = "left"; }); x.restore(); }
  fade(span(b, 31.3, 31.7), () => { type("Geist400", 27, -0.01); x.fillStyle = C.muted; x.fillText("Independent reseller. Not affiliated with Spotify.", M, 1624); });
}

export function draw(b) {
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = "source-over"; x.textAlign = "left"; x.fillStyle = C.ink; x.fillRect(0, 0, W, H);
  // A small push on the heavy beats, so the hits are felt.
  const kick = 0.016 * hit(b, 0, 0.7) + 0.02 * hit(b, 16, 0.6) + 0.01 * hit(b, 6, 0.6) + 0.012 * hit(b, 32, 0.8), z = 1 + kick; x.translate(W / 2, H / 2); x.scale(z, z); x.translate(-W / 2, -H / 2);
  const early = out(span(b, -0.5, 1.4), 3) * (1 - both(span(b, 6.9, 8.1), 3)), late = both(span(b, 28.2, 30), 3); glow(b, (early || late) * (1 + 0.05 * hit(b, 0, 1) + 0.03 * hit(b % 2, 0, 1)));
  rules(b, 3.6, 17.5, 0.13); rules(b, 20.2, 40, 0.13);
  if (b < 9) record(Math.min(both(span(b, 3.45, 4.1), 2), 1 - span(b, 8.1, 8.45))); else if (b > 27) record(both(span(b, 27.8, 28.25), 2));
  rays(b, b < 9 ? (span(b, 5.96, 6.02) * 0.95 + 1.1 * hit(b, 6, 0.8)) * (1 - span(b, 6.8, 7.4)) : span(b, 29.9, 30) * (0.85 + 0.08 * Math.sin(b * 2)) + 1.1 * hit(b, 30, 0.8) + 1.3 * hit(b, 32, 1.4));
  name(b); offer(b); chart(b); tower(b); saving(b); steps(b); dial(b); close(b);
  if (b < 17.7) corner(b, 4.2, 40); else if (b < 19.8) corner(b, 17.7, 40, C.ink); else corner(b, 19.8, 28.2);
}
