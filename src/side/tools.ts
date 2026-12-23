import { k } from "@/content/say";

/*
  SIDE B AS A WHOLE
  Four tools that belong together, and the page in front of them. Every list of
  them, in the bar, the menu and on the start page, comes from here.
*/
export type ToolId = "studio" | "guitar" | "splitter" | "tuner";
export const HOME = "/side-b";
export const TOOLS: readonly { id: ToolId; to: string; name: string; short: string; about: string }[] = [
  { id: "studio", to: "/studio", name: k("Studio"), short: k("Studio"), about: k("Make beats, record, mix and finish a song.") },
  { id: "guitar", to: "/guitar", name: k("Guitar"), short: k("Guitar"), about: k("Plug in and play through amps and pedals.") },
  { id: "splitter", to: "/splitter", name: k("Song splitter"), short: k("Splitter"), about: k("Take the vocals, drums, bass and more out of any song.") },
  { id: "tuner", to: "/tuner", name: k("Tuner"), short: k("Tuner"), about: k("Tune a guitar, bass, ukulele or anything else.") },
];
