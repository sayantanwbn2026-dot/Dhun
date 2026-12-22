import url from "./worklet.js?url&no-inline";

/** Fetched while the page settles, so pressing the power never waits for the network. */
export const warmWorklets = () => void fetch(url).then((r) => r.arrayBuffer()).catch(() => {});

export async function loadWorklets(ctx: BaseAudioContext) {
  if (!ctx.audioWorklet) throw new Error("no worklet");
  // On a connection that stalls, play without it rather than leave someone waiting.
  await Promise.race([ctx.audioWorklet.addModule(url), new Promise((_, no) => setTimeout(() => no(new Error("too slow")), 5000))]);
}
