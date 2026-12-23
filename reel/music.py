"""
THE MUSIC
Made from nothing but sums: no samples, no recordings. 100 BPM, 8 bars and a
tail, D minor going to F. Every sound that belongs to something on screen is
placed by the same beat numbers as the picture in scene.mjs.
python3 music.py out.wav
"""
import sys, numpy as np
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
from scipy.io import wavfile
R = 48000; BEAT = 0.6; N = R * 20; rng = np.random.default_rng(33)
TAIL = R * 3
def at(b): return int(round(b * BEAT * R))
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def t_(sec): return np.arange(int(sec * R)) / R
def bus(): return np.zeros((N + TAIL, 2))
def put(to, b, x, g=1.0, pan=0.0):
    x = np.asarray(x); i = at(b)
    if i < 0: x = x[-i:]; i = 0
    if x.ndim == 1: a = (pan + 1) * np.pi / 4; x = np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.2
    n = min(len(x), len(to) - i)
    if n > 0: to[i:i + n] += x[:n] * g
def filt(x, kind, f, order=2): return sosfilt(butter(order, np.clip(np.asarray(f, float) / (R / 2), 1e-4, 0.98), kind, output="sos"), x, axis=0)
def env(n, a, d, curve=1.0): t = np.arange(n) / R; return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d * curve)
def edge(x, ms=4): n = int(R * ms / 1000); x = x.copy(); r = np.linspace(1, 0, n); x[-n:] *= r if x.ndim == 1 else r[:, None]; return x
def noise(sec): return rng.standard_normal(int(sec * R))
def sweepnoise(sec, f0, f1, q=1.2, shape=lambda k: k):
    """Air that moves from one pitch to another: a band of noise, in short overlapping pieces."""
    n = int(sec * R); x = rng.standard_normal(n + 4096); y = np.zeros(n + 4096); w = np.hanning(2048); f = np.fft.rfftfreq(2048, 1 / R)
    for i in range(0, n, 512):
        c = f0 * (f1 / f0) ** shape(i / n); y[i:i + 2048] += np.fft.irfft(np.fft.rfft(x[i:i + 2048] * w) * np.exp(-0.5 * (np.log2(np.maximum(f, 1) / c) * q) ** 2)) * w
    return y[:n] / (np.abs(y).max() + 1e-9)

# ---- drums ----
def kick(v=1.0):
    t = t_(0.42); f = 47 + 150 * np.exp(-t * 42) + 420 * np.exp(-t * 260); x = np.sin(2 * np.pi * np.cumsum(f) / R) * np.exp(-t * 8.2); x = np.tanh(x * 2.1) * 0.86; c = filt(noise(0.012), "highpass", 2500) * np.linspace(1, 0, int(0.012 * R)); x[:len(c)] += c * 0.16; return edge(x) * v
def clap(v=1.0):
    n = noise(0.32); t = t_(0.32); e = sum(np.where(t >= o, np.exp(-(t - o) * 190), 0) for o in (0, 0.011, 0.021)) * 0.6 + np.where(t >= 0.03, np.exp(-(t - 0.03) * 19), 0); x = filt(filt(n, "highpass", 850), "lowpass", 9000) * e; body = np.sin(2 * np.pi * 196 * t) * np.exp(-t * 38) * 0.35; return edge(np.tanh((x * 0.7 + body) * 1.3)) * v
def hat(v=1.0, long=False):
    s = 0.3 if long else 0.07; t = t_(s); m = sum(np.sign(np.sin(2 * np.pi * f * t + i)) for i, f in enumerate((3267, 4913, 5531, 6722, 7891, 9377))) / 6; x = filt(m * 0.6 + noise(s) * 0.5, "highpass", 7600, 4) * np.exp(-t * (13 if long else 62)); return edge(x) * v
def shaker(v=1.0): t = t_(0.11); return edge(filt(noise(0.11), "bandpass", (4200, 9500)) * np.minimum(1, t / 0.022) * np.exp(-t * 34)) * v
def tabla(m, v=1.0, bend=0.0, s=0.5):
    """A small tuned drum: a skin with a few partials that ring almost in tune."""
    t = t_(s); f = hz(m) * (1 + bend * (1 - np.exp(-t * 16)) + 0.05 * np.exp(-t * 90)); p = 2 * np.pi * np.cumsum(f) / R; x = sum(a * np.sin(p * r) * np.exp(-t * d) for r, a, d in ((1, 1, 9), (2.0, 0.55, 13), (3.01, 0.4, 17), (4.02, 0.18, 24), (5.1, 0.1, 34))); c = filt(noise(0.008), "bandpass", (1500, 7000)); x[:len(c)] += c * 0.35; return edge(x) * 0.5 * v
def crash(v=1.0, s=2.6): t = t_(s); a, b = (filt(noise(s), "highpass", 3800) * (np.exp(-t * 2.1) * 0.8 + np.exp(-t * 16)) for _ in range(2)); return edge(np.stack([a, b], 1)) * 0.32 * v
def boom(v=1.0): t = t_(1.7); f = 34 + 52 * np.exp(-t * 7); return edge(np.tanh(np.sin(2 * np.pi * np.cumsum(f) / R) * np.exp(-t * 2.3) * 1.7)) * 0.75 * v

# ---- tuned things ----
def string(m, s=1.7, bright=0.5, v=1.0):
    """A struck string, like a santoor: two strings a hair apart, each a loop that slowly loses its shine."""
    out = 0
    for cents in (-3, 4):
        f = hz(m) * 2 ** (cents / 1200); period = R / f; L = int(period - 0.5); frac = period - 0.5 - L; n = int(s * R); y = np.zeros(n + L + 2); ex = rng.uniform(-1, 1, L); k = int(L * 0.13) + 1; ex = ex - np.roll(ex, k); a = 0.25 + 0.7 * bright; e = np.zeros(L); z = 0.0
        for i in range(L): z += a * (ex[i] - z); e[i] = z
        y[:L] = e / (np.abs(e).max() + 1e-9); damp = 0.5 ** (1 / (f * (0.55 + 60 / f)))
        # Worked out a whole turn of the loop at a time.
        i = L
        while i < n + L:
            j = min(i + L - 1, n + L); o = np.arange(i, j) - L; d0 = y[o]; d1 = np.where(o > 0, y[o - 1], 0); d2 = np.where(o > 1, y[o - 2], 0); half0 = (1 - frac) * d0 + frac * d1; half1 = (1 - frac) * d1 + frac * d2; y[i:j] = damp * 0.5 * (half0 + half1); i = j
        out = out + y[L:L + n]
    t = t_(s); return edge(out[:len(t)] * 0.5 * np.minimum(1, t / 0.0008), 30) * v
def bell(m, s=1.2, v=1.0): t = t_(s); f = hz(m); return edge(np.sin(2 * np.pi * f * t + 1.6 * np.exp(-t * 9) * np.sin(2 * np.pi * f * 3.5 * t)) * np.exp(-t * 4.6) * np.minimum(1, t / 0.002)) * v
def saws(m, s, voices=7, spread=13):
    t = t_(s); L = np.zeros(len(t)); Rr = np.zeros(len(t))
    for i in range(voices):
        c = (i - (voices - 1) / 2) / ((voices - 1) / 2); f = hz(m) * 2 ** (c * spread / 1200); p = (t * f + rng.random()) % 1; d = f / R; y = 2 * p - 1; a = p < d; b = p > 1 - d; y[a] -= 2 * (p[a] / d) - (p[a] / d) ** 2 - 1; q = (p[b] - 1) / d; y[b] -= q * q + 2 * q + 1; L += y * np.sqrt(0.5 - 0.42 * c); Rr += y * np.sqrt(0.5 + 0.42 * c)
    return np.stack([L, Rr], 1) / voices ** 0.5
def sub808(m, s, slide=None):
    t = t_(s); f = np.full(len(t), hz(m)); 
    if slide is not None: f = hz(m) * (hz(slide) / hz(m)) ** np.clip((t - s * 0.55) / 0.09, 0, 1)
    x = np.sin(2 * np.pi * np.cumsum(f * (1 + 0.35 * np.exp(-t * 60))) / R); return edge(np.tanh(x * 1.7) * 0.72 * np.minimum(1, t / 0.004) * np.exp(-t * 0.9), 26)
def tick(m, v=1.0): t = t_(0.09); f = hz(m); return edge((np.sin(2 * np.pi * f * t) * np.exp(-t * 55) + 0.4 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 95))) * v
def click(v=1.0): x = filt(noise(0.03), "bandpass", (1800, 8000)) * np.exp(-t_(0.03) * 260); return x * v

drums, tops, low, keys, pads, fx = (bus() for _ in range(6)); ROOM, HALL = bus(), bus()

# The chords, one to a bar. Dm9, Bbmaj9, F, C, then the drop on Bb, F, C, and home to F.
CH = [(38, (57, 60, 64, 65)), (34, (57, 60, 62, 65)), (41, (57, 60, 64, 67)), (36, (55, 60, 62, 67)), (34, (58, 62, 65, 69)), (41, (57, 60, 65, 72)), (36, (55, 60, 64, 67)), (38, (57, 60, 65, 69))]
FINAL = (41, (53, 57, 60, 64, 67, 72))
# The name's own tune, four notes: D, h, u, n. It opens and closes the film.
TUNE = (74, 77, 79, 84)

# bar 1: the name
put(drums, 0, kick(1.0)); put(fx, 0, boom(0.8)); put(fx, 0, crash(0.55)); put(drums, 0.5, kick(0.5))
for i, m in enumerate((62, 65, 69)): put(keys, 0, string(m, 2.4, 0.6), 0.5, (i - 1) * 0.4)
for i, m in enumerate(TUNE): put(keys, 1 + i * 0.25, string(m, 2.2, 0.75), 0.92, -0.25 + i * 0.17); put(keys, 1 + i * 0.25, bell(m + 12, 0.8), 0.13, 0.3 - i * 0.2); put(drums, 1 + i * 0.25, click(0.5))
put(drums, 2, kick(0.95)); put(tops, 2, clap(0.4)); put(low, 2, sub808(38, 1.0), 0.8); put(keys, 2, string(86, 2.0, 0.6), 0.5, 0.2); put(keys, 3, tabla(62, 0.6), 1, 0.2); put(keys, 3.5, tabla(69, 0.5), 1, -0.2); put(keys, 3.75, tabla(67, 0.6, 0.12), 1, 0.1)
put(fx, 2.95, sweepnoise(BEAT * 1.05, 300, 5200, 1.1) * np.linspace(0, 1, int(BEAT * 1.05 * R)) ** 2, 0.22)
# the crackle of a record while the 3D one is on screen
for a, z in ((3.8, 8.2), (28, 33)):
    for b in np.sort(rng.uniform(a, z, 46)): put(fx, b, click(rng.uniform(0.04, 0.2)), 1, rng.uniform(-0.8, 0.8))

# the groove: which sixteenths, how hard
KICKS = {1: (0, 1.5, 2, 3.25), 2: (0, 1.5, 2, 2.75), 3: (0, 1, 2, 2.5), 4: (0, 1.5, 2.5, 3.5), 5: (0, 1, 1.5, 2, 3), 6: (0, 1.5, 2, 2.75, 3.5), 7: (0, 0.5, 1, 2)}
for bar, ks in KICKS.items():
    for k in ks: put(drums, bar * 4 + k, kick(1.0 if k % 1 == 0 else 0.86))
    for k in (1, 3):
        if bar != 3 and not (bar == 7 and k == 3): put(tops, bar * 4 + k, clap(0.62 if bar < 4 else 0.85))
    if bar < 7:
        for i in range(16):
            b = bar * 4 + i / 4 + (0.018 if i % 2 else 0)
            if bar == 3 and i >= 14: continue
            put(tops, b, hat((0.34, 0.13, 0.24, 0.15)[i % 4] * (0.75 if bar == 1 else 1)), 1, 0.22); put(tops, b, shaker((0.1, 0.17, 0.12, 0.2)[i % 4]), 1, -0.4)
        for i in ((6, 14) if bar > 3 else (14,)):
            if bar != 3: put(tops, bar * 4 + i / 4, hat(0.22, True), 1, 0.15)
for b in (17.875, 21.875, 25.875):
    for j in range(3): put(tops, b - 0.125 + j / 12, hat(0.2 + j * 0.05), 1, 0.3)
# small tuned drums talk between the beats
for bar in range(1, 7):
    for k, m, v, bend in ((0.75, 62, 0.42, 0), (1.25, 69, 0.3, 0), (1.75, 57, 0.5, 0.14), (2.25, 62, 0.34, 0), (2.75, 69, 0.4, 0), (3.5, 57, 0.5, 0.18), (3.75, 74, 0.26, 0)):
        if bar == 3 and k > 2.5: continue
        put(keys, bar * 4 + k, tabla(m, v, bend), 0.8, 0.35 if m > 65 else -0.3)
# bass
BASS = {1: ((0, 1.4), (1.5, 0.45), (2, 1.6)), 2: ((0, 1.4), (1.5, 0.45), (2, 0.7), (2.75, 1.1)), 3: ((0, 0.9), (1, 0.9), (2, 0.45), (2.5, 0.9)), 4: ((0, 1.35), (1.5, 0.9), (2.5, 0.9), (3.5, 0.45)), 5: ((0, 0.9), (1, 0.45), (1.5, 0.45), (2, 0.9), (3, 0.9)), 6: ((0, 1.4), (1.5, 0.45), (2, 0.7), (2.75, 0.7), (3.5, 0.45)), 7: ((0, 0.9), (1, 0.9))}
for bar, notes in BASS.items():
    r = CH[bar][0]; r = r if r >= 36 else r + 0
    for i, (k, d) in enumerate(notes): put(low, bar * 4 + k, sub808(r + (12 if (bar in (4, 6) and i == len(notes) - 1) else 0), d * BEAT, r + 12 if (bar in (5,) and i == 3) else None), 0.92)
put(low, 30, sub808(36, 1.9 * BEAT), 0.92)
# chords: long and soft at first, then short stabs after the drop
def chord(b, beats, notes, cut, g, a=0.02, rel=0.25):
    s = beats * BEAT + rel; x = sum(saws(m, s) for m in notes) / len(notes) ** 0.5; t = t_(s); e = np.minimum(1, t / a) * np.where(t < beats * BEAT, 1, np.exp(-(t - beats * BEAT) / (rel / 4))); put(pads, b, filt(filt(x, "lowpass", cut, 2), "highpass", 160) * e[:, None], g)
for bar in (0, 1, 2): chord(bar * 4, 4, CH[bar][1], (700, 1300, 2100)[bar], (0.16, 0.2, 0.21)[bar], 0.25 if bar else 0.01)
for i in range(6): chord(12 + i * 0.5, 0.5, CH[3][1], 900 + i * 700, 0.17 + i * 0.012, 0.01, 0.05)
for bar in (4, 5, 6):
    for k, d in ((0, 0.7), (1.5, 0.35), (2.5, 0.35), (3.25, 0.3)) if bar != 5 else ((0, 0.4), (1, 0.4), (2, 0.4), (3, 0.6)): chord(bar * 4 + k, d, CH[bar][1], 5200, 0.34, 0.004, 0.12)
    chord(bar * 4, 4, [m - 12 for m in CH[bar][1][:3]], 1100, 0.13, 0.05)
chord(28, 2, CH[7][1], 2600, 0.22, 0.05); chord(30, 2, (55, 60, 62, 67), 3800, 0.24, 0.02)
# the lead, on strings, after the drop: the name's four notes turned over and answered
LEAD = {16: 82, 16.5: 81, 16.75: 77, 17.5: 74, 17.75: 77, 18: 81, 18.5: 84, 19: 82, 19.5: 81, 19.75: 77, 20: 84, 21: 81, 22: 79, 23: 84, 23.5: 89, 24: 84, 24.5: 79, 24.75: 76, 25.25: 79, 25.5: 84, 26: 86, 26.5: 84, 26.75: 79, 27.25: 76, 27.5: 79, 27.75: 81}
for b, m in LEAD.items(): put(keys, b, string(m, 1.7, 0.8), 0.72, 0.12 * np.sin(b * 2)); put(keys, b, string(m - 12, 1.4, 0.5), 0.32, -0.2)

# ---- what is on screen, heard ----
put(fx, 5.94, click(1.1)); put(fx, 6, boom(0.3))                                               # the needle lands
for i in range(3): put(fx, 6 + i * 0.25, tick(74 + i * 5), 0.16, 0.3)                            # three prices
for i in range(10): put(keys, 8.75 + i * 0.25, string((89, 86, 84, 81, 79, 77, 74, 72, 69, 67)[i], 1.1, 0.7), 0.5, -0.5 + i * 0.1); put(fx, 8.75 + i * 0.25, click(0.32))   # the grooves come off, dearest first
put(keys, 11, string(65, 2.4, 0.9), 0.8); put(keys, 11, bell(89, 1.2), 0.2); put(fx, 11, boom(0.35))          # India
for i in range(12): b = 12 + i * 0.25; m = 60 + (0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 28)[i]; put(keys, b, string(m, 0.8, 0.85), 0.5 + i * 0.03, (-1) ** i * 0.35); put(tops, b, clap(0.16 + i * 0.035)); put(fx, b, tick(m + 12), 0.17); put(fx, b - 0.2, sweepnoise(0.13, 900, 3800) * np.linspace(0, 1, int(0.13 * R)), 0.07, (-1) ** i * 0.7)   # twelve payments
r = sweepnoise(BEAT * 3.6, 220, 9500, 1.0, lambda k: k ** 1.5) * np.linspace(0, 1, int(BEAT * 3.6 * R)) ** 2.4; put(fx, 12.2, np.stack([r, np.roll(r, 240)], 1), 0.3)
t = t_(BEAT * 1.0); up = np.sin(2 * np.pi * np.cumsum(220 * 2 ** (t / t[-1] * 2)) / R) * (t / t[-1]) ** 2; put(fx, 14.8, up * np.linspace(1, 0.9, len(up)), 0.07)
put(fx, 16, boom(1.0)); put(fx, 16, crash(1.0)); put(tops, 16, clap(0.5)); put(fx, 16, click(0.8))           # the drop
for i in range(14): put(fx, 16.02 + i * 0.04, tick(84 + i % 5), 0.07 * (1 - i / 16), 0.3)
t = t_(BEAT * 0.5); up = np.sin(2 * np.pi * np.cumsum(330 * 2 ** (t / t[-1] * 1.6)) / R) * (0.3 + 0.7 * t / t[-1]); put(fx, 17, edge(up), 0.13); put(fx, 17, sweepnoise(BEAT * 0.5, 500, 7000) * np.linspace(0, 1, len(t)) ** 2, 0.2)
put(fx, 17.5, crash(0.85)); put(fx, 17.5, boom(0.7))                                                           # the saving fills the screen
for i in range(20): put(fx, 17.58 + i * 0.04, tick(77 + (i * 5) % 12), 0.085 * (1 - i / 26), -0.3 + i * 0.03)
for i, m in enumerate((77, 81, 84, 89)): put(keys, 18.5 + i * 0.0625, bell(m, 1.0), 0.16, -0.4 + i * 0.27)          # 84% less
put(fx, 19.45, sweepnoise(BEAT * 0.55, 6000, 500) * np.hanning(int(BEAT * 0.55 * R)), 0.2)                       # it shuts
for b, m in ((20.2, 72), (20.5, 77), (20.75, 84)): put(fx, b, tick(m), 0.24); put(fx, b, click(0.4))                # 1, 3, 12 months
put(fx, 21.22, bell(84, 0.7), 0.16); put(fx, 21.3, bell(91, 0.9), 0.16)                                         # paid
put(fx, 22.25, bell(96, 0.8), 0.13); put(fx, 22.0, sweepnoise(0.18, 1200, 5200) * np.hanning(int(0.18 * R)), 0.13)   # a letter
put(fx, 23.42, click(1.2)); put(drums, 23.42, tabla(50, 0.7))                                                    # play
for i in range(12): put(fx, 24 + (i + 1) * 1.25 / 12, tick(72 + i), 0.12, -0.5 + i / 11)                          # twelve months pass
put(fx, 25.7, sweepnoise(BEAT * 0.38, 5000, 700) * np.hanning(int(BEAT * 0.38 * R)), 0.17)                       # and go back to five
for i in range(7): put(fx, 26.68 + i * 0.11, tick(76 + (0, 3, 5, 8, 10, 12, 15)[i]), 0.2, -0.5 + i / 6); put(fx, 26.68 + i * 0.11, click(0.35))   # seven come home
r = sweepnoise(BEAT * 1.0, 400, 6000, 1.1) * np.linspace(0, 1, int(BEAT * R)) ** 2; put(fx, 27, r, 0.2)
put(fx, 28, crash(0.6)); put(fx, 28, boom(0.6))
for i, m in enumerate(TUNE): put(keys, 29 + i * 0.25, string(m, 2.4, 0.8), 0.95, -0.25 + i * 0.17); put(keys, 29 + i * 0.25, bell(m + 12, 0.9), 0.14); put(drums, 29 + i * 0.25, click(0.45))
put(keys, 30, string(86, 2.0, 0.7), 0.55); put(fx, 29.95, click(1.0)); put(drums, 30, kick(0.9)); put(tops, 30.5, hat(0.2, True)); put(drums, 31, kick(0.8)); put(tops, 31, clap(0.6)); put(fx, 31, tick(84), 0.2)
for i, k in enumerate((31.25, 31.5, 31.625, 31.75, 31.875)): put(keys, k, tabla((62, 65, 69, 72, 74)[i], 0.35 + i * 0.08), 0.9, (-1) ** i * 0.3)
# home
put(drums, 32, kick(1.0)); put(fx, 32, boom(1.0)); put(fx, 32, crash(0.8, 1.6)); put(tops, 32, clap(0.5)); put(low, 32, sub808(FINAL[0], 0.8), 0.85); chord(32, 1.0, FINAL[1], 5200, 0.36, 0.004, 0.5)
for i, m in enumerate((65, 72, 77, 81, 84, 89)): put(keys, 32 + i * 0.02, string(m, 1.6, 0.85), 0.6, -0.5 + i * 0.2)

# ---- the mix ----
def room(sec, dark):
    n = int(sec * R); t = np.arange(n) / R; x = np.stack([rng.standard_normal(n), rng.standard_normal(n)], 1) * np.exp(-t * 6.9 / sec)[:, None]; x[:int(0.012 * R)] = 0; x = filt(filt(x, "lowpass", dark), "highpass", 260); return x / np.sqrt((x ** 2).sum(0))
hall, small = room(2.1, 6500), room(0.6, 8500); wet = lambda x, ir: np.stack([fftconvolve(x[:, i], ir[:, i])[:len(x)] for i in range(2)], 1)
def echo(x, beats, back, times=4):
    y = np.zeros_like(x); d = at(beats); s = filt(x, "lowpass", 4200)
    for i in range(1, times + 1): y[d * i:] += (s if i % 2 else s[:, ::-1])[:-d * i] * back ** i
    return y
# Everything soft gives way for a moment when the kick lands.
duck = np.ones(N + TAIL); hits = [0, 2] + [b * 4 + k for b, ks in KICKS.items() for k in ks] + [30, 31, 32]
for b in hits: i = at(b); n = int(0.3 * R); k = np.linspace(0, 1, n); duck[i:i + n] = np.minimum(duck[i:i + n], 0.25 + 0.75 * k ** 1.4)
duck = duck[:, None]; keys = filt(keys, "highpass", 130); keys_ = keys + echo(keys, 0.75, 0.34) * 0.55
# A phone has no low end, so the bass is given a voice an octave and more above itself.
growl = filt(filt(np.tanh(low * 3.2), "highpass", 170), "lowpass", 1500); keys_ = keys_ + filt(keys_, "highpass", 2200) * 0.5
mix = drums * 0.74 + filt(drums, "bandpass", (110, 420)) * 0.35 + tops * 0.98 + wet(tops, small) * 0.2 + low * 0.36 * (0.35 + 0.65 * duck) + growl * 0.17 * (0.35 + 0.65 * duck) + pads * 2.1 * duck + wet(pads, hall) * 0.62 * duck + keys_ * 0.92 * (0.6 + 0.4 * duck) + wet(keys_, hall) * 0.5 * (0.4 + 0.6 * duck) + fx * 0.95 + wet(fx, hall) * 0.24
mix = mix[:N]
# A breath of silence just before the drop.
g = np.ones(N); a, z = at(15.52), at(16); g[a:z] = np.maximum(0.0, 1 - np.linspace(0, 1, z - a) * 3.2) ; mix *= g[:, None]
side = (mix[:, 0] - mix[:, 1]) / 2; mid = mix.mean(1); side = filt(side, "highpass", 180) * 1.5; mix = np.stack([mid + side, mid - side], 1)
mix = filt(mix, "highpass", 28); air = filt(mix, "highpass", 7000); mix = mix + air * 0.25
def press(x, ceiling=0.87, drive=1.0):
    """Holds the loudest moments down smoothly, looking 4 ms ahead, on peaks measured between the samples too."""
    x = x * drive; up = np.abs(resample_poly(x, 4, 1, axis=0)).max(1).reshape(-1, 4).max(1); need = np.minimum(1, ceiling / np.maximum(up, 1e-9)); n = int(0.004 * R); from scipy.ndimage import minimum_filter1d, uniform_filter1d
    need = minimum_filter1d(need, 2 * n + 1); y = np.empty_like(need); g = 1.0; rel = np.exp(-1 / (0.09 * R))
    for i, v in enumerate(need): g = v if v < g else v + (g - v) * rel; y[i] = g
    return x * uniform_filter1d(y, n)[:, None]
mix = np.tanh(mix * 0.9 / np.percentile(np.abs(mix), 99.7) * 0.95) ; mix = press(mix, 0.87, float(sys.argv[2]) if len(sys.argv) > 2 else 1.0)
end = np.ones(N); e = at(33.33) - at(32.75); end[-e:] = np.cos(np.linspace(0, np.pi / 2, e)) ** 1.2; mix *= end[:, None] * 0.84
wavfile.write(sys.argv[1], R, (np.clip(mix, -1, 1) * 32767 + rng.uniform(-0.5, 0.5, mix.shape)).astype(np.int16)); print("written", len(mix) / R, "s, peak", round(float(np.abs(mix).max()), 3))
