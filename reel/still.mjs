// A few moments side by side, to look at. node still.mjs <plates> <fonts> <out.png> <scale> beat beat ...
import { createCanvas } from "@napi-rs/canvas"; import { writeFileSync } from "node:fs"; import { BEAT, FPS, H, W } from "./time.mjs"; import { canvas, draw, fonts, plate } from "./scene.mjs";
const [, , plates, dir, to, scale, ...beats] = process.argv, s = +scale; fonts(dir); const c = createCanvas(Math.ceil(W * s) * beats.length, H * s), y = c.getContext("2d");
beats.forEach((b, i) => { plate(plates, Math.round(+b * BEAT * FPS)); draw(+b); y.imageSmoothingQuality = "high"; y.drawImage(canvas, i * W * s, 0, W * s - 4, H * s); }); writeFileSync(to, c.toBuffer("image/png"));
