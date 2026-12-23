# The reel

A 20-second vertical film for Dhun (1080 × 1920, 60 frames a second), drawn in code and cut to 100 BPM. One beat is 0.6 seconds, and a 33⅓ record turns exactly once every three beats, so the record in the film really is spinning in time.

Every price in it comes from the shop's own code. Change the prices, run the steps again, and the film says the new ones.

## What happens when

| Beats | On screen |
| --- | --- |
| 0 to 4 | Four bars turn into the name, and what it means |
| 4 to 8 | The offer, over a record that is really playing, with the three prices |
| 8 to 12 | The grooves unroll into Spotify's price in eleven countries |
| 12 to 16 | A year at home, stacked month by month |
| 16 to 20 | The same year with Dhun, and what is left over |
| 20 to 24 | Pay once, check your email, press play |
| 24 to 28 | It never renews, and unused months come back |
| 28 to 33⅓ | The record again, the name and the price |

The times live in `time.mjs`. The picture and the sound both read from the same beats.

## Make it again

You need Node 22, Python 3 with NumPy, and ffmpeg.

```bash
npm install
```

Work out the figures from the shop's prices:

```bash
node facts.mjs
```

Film the record (387 pictures, only needed if `record.mjs` or `time.mjs` change):

```bash
SUB=4 HANDS=4 node plates.mjs out/plates
```

Write the music:

```bash
python3 music.py out/music.wav
```

Put it together (the second folder holds Geist and Geist Mono as plain TTF files, one per weight: `Geist300.ttf` to `Geist600.ttf`, `GeistMono500.ttf` and `GeistMono700.ttf`):

```bash
node render.mjs out/plates out/fonts out/music.wav out/dhun.mp4
```

`node still.mjs out/plates out/fonts still.png 0.3 17.3` draws a single moment, here beat 17.3 at 0.3 of full size, which is the quick way to check a change.

## Rules it keeps

- No Spotify logo, icon or green, and it says "Independent reseller. Not affiliated with Spotify."
- No delivery time, no countdown, no made-up reviews or customer numbers, and no claim to be the cheapest.
- The music is made from scratch in `music.py`. No samples or songs, so there is nothing to license.
