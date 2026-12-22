import url from "./worklet.js?url&no-inline";

export async function loadWorklets(ctx: BaseAudioContext) {
  if (!ctx.audioWorklet) throw new Error("no worklet");
  await ctx.audioWorklet.addModule(url);
}
