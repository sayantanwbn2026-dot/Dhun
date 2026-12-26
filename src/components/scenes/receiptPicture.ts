/** The receipt as a picture to share, 1080 by 1350. Drawn in the visitor's own browser and sent nowhere. */
export type Lines = { brand: string; date: string; what: string; rows: { label: string; price: string }[]; keep: string; kept: string; less: string; small: string; site: string; note: string };

export async function receiptPicture(r: Lines): Promise<Blob> {
  const W = 1080, H = 1350, c = document.createElement("canvas"), g = c.getContext("2d")!, sans = '"Geist Variable", system-ui, sans-serif', mono = '"Geist Mono Variable", ui-monospace, monospace';
  c.width = W; c.height = H;
  await Promise.all([`400 34px ${sans}`, `300 130px ${sans}`, `600 34px ${sans}`, `700 90px ${mono}`].map((f) => document.fonts.load(f).catch(() => [])));
  const css = getComputedStyle(document.documentElement), ink = "#0d0d0f", grey = "#55555c";
  g.fillStyle = css.getPropertyValue("--yellow").trim() || "#f2fb56"; g.fillRect(0, 0, W, H);

  // The paper, with a torn edge at both ends.
  const x = 130, w = W - 2 * x, top = 96, bottom = 1130, tooth = 20, n = w / tooth;
  g.beginPath(); g.moveTo(x, top + 12);
  for (let i = 0; i < n; i++) { g.lineTo(x + (i + 0.5) * tooth, top); g.lineTo(x + (i + 1) * tooth, top + 12); }
  for (let i = n; i > 0; i--) { g.lineTo(x + i * tooth, bottom - 12); g.lineTo(x + (i - 0.5) * tooth, bottom); }
  g.lineTo(x, bottom - 12); g.closePath(); g.fillStyle = "#fcfcfc"; g.fill();

  const left = x + 56, right = x + w - 56, wide = right - left;
  const put = (text: string, px: number, y: number, font: string, colour = ink, at: CanvasTextAlign = "left", most = wide) => {
    g.font = font; g.fillStyle = colour; g.textAlign = at; g.letterSpacing = "-0.02em";
    // A long country or price gets smaller rather than running off the paper.
    const over = g.measureText(text).width / most;
    if (over > 1) g.font = font.replace(/(\d+)px/, (_, s) => `${Math.floor(Number(s) / over)}px`);
    g.fillText(text, px, y);
  };
  const rule = (y: number) => { g.fillStyle = "rgb(13 13 15 / 0.3)"; g.fillRect(left, y, wide, 2); };
  const wrap = (text: string, y: number, font: string, colour: string, line: number) => {
    g.font = font; g.letterSpacing = "-0.02em"; g.fillStyle = colour; g.textAlign = "left";
    let row = "";
    for (const word of text.split(" ")) { if (row && g.measureText(`${row} ${word}`).width > wide) { g.fillText(row, left, y); y += line; row = word; } else row = row ? `${row} ${word}` : word; }
    g.fillText(row, left, y);
  };

  put(r.brand, left, 222, `700 76px ${mono}`, ink, "left", wide * 0.6);
  put(r.date, right, 218, `400 30px ${sans}`, grey, "right", wide * 0.42);
  rule(268);
  put(r.what, left, 340, `600 38px ${sans}`);
  r.rows.forEach((row, i) => { put(row.label, left, 424 + i * 68, `400 34px ${sans}`, grey, "left", wide * 0.66); put(row.price, right, 424 + i * 68, `400 38px ${sans}`, ink, "right", wide * 0.32); });
  rule(548);
  put(r.keep, left, 624, `400 38px ${sans}`);
  put(r.kept, left - 8, 766, `300 158px ${sans}`);
  put(r.less, left, 836, `400 34px ${sans}`, grey);
  rule(884);
  wrap(r.small, 936, `400 26px ${sans}`, grey, 36);
  // A tune where a till would print its bars.
  g.fillStyle = ink;
  for (let i = 0; i < 92; i++) { const h = barAt(i / 92) * 74; g.fillRect(left + (i * wide) / 92, 1078 - h, 4, h); }

  put(r.site, x, 1222, `600 46px ${sans}`, ink, "left", w);
  put(r.note, x, 1272, `400 27px ${sans}`, "rgb(13 13 15 / 0.78)", "left", w);
  return new Promise((yes, no) => c.toBlob((b) => (b ? yes(b) : no(new Error("The picture could not be made"))), "image/png"));
}

/** How tall the bar is at this point of the tune, 0 to 1. */
export const barAt = (t: number) => 0.18 + 0.82 * Math.abs(Math.sin(t * 61) * 0.5 + Math.sin(t * 23 + 1) * 0.32 + Math.sin(t * 11) * 0.18) * Math.sin(Math.PI * (0.06 + 0.88 * t)) ** 0.5;
