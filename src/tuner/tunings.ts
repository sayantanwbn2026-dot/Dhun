import { k } from "@/content/say";

/* What the strings of each instrument are tuned to, lowest first the way they are counted. 69 is the A of 440 Hz. */
export type Tuning = readonly [name: string, notes: readonly number[]];
export type Tool = { id: string; name: string; tunings: readonly Tuning[] };
export const TOOLS: readonly Tool[] = [
  { id: "guitar", name: k("Guitar"), tunings: [[k("Standard"), [40, 45, 50, 55, 59, 64]], [k("Half step down"), [39, 44, 49, 54, 58, 63]], [k("Whole step down"), [38, 43, 48, 53, 57, 62]], [k("Drop D"), [38, 45, 50, 55, 59, 64]], [k("Drop C"), [36, 43, 48, 53, 57, 62]], ["DADGAD", [38, 45, 50, 55, 57, 62]], [k("Open G"), [38, 43, 50, 55, 59, 62]], [k("Open D"), [38, 45, 50, 54, 57, 62]], [k("Open E"), [40, 47, 52, 56, 59, 64]], [k("Seven strings"), [35, 40, 45, 50, 55, 59, 64]]] },
  { id: "bass", name: k("Bass"), tunings: [[k("Standard"), [28, 33, 38, 43]], [k("Drop D"), [26, 33, 38, 43]], [k("Half step down"), [27, 32, 37, 42]], [k("Five strings"), [23, 28, 33, 38, 43]]] },
  { id: "ukulele", name: k("Ukulele"), tunings: [[k("Standard"), [67, 60, 64, 69]], [k("Low G"), [55, 60, 64, 69]], [k("Baritone"), [50, 55, 59, 64]]] },
  { id: "violin", name: k("Violin"), tunings: [[k("Standard"), [55, 62, 69, 76]], [k("Carnatic, in D"), [50, 57, 62, 69]]] },
  { id: "viola", name: k("Viola"), tunings: [[k("Standard"), [48, 55, 62, 69]]] },
  { id: "cello", name: k("Cello"), tunings: [[k("Standard"), [36, 43, 50, 57]]] },
  { id: "mandolin", name: k("Mandolin"), tunings: [[k("Standard"), [55, 62, 69, 76]]] },
  { id: "banjo", name: k("Banjo"), tunings: [[k("Open G"), [67, 50, 55, 59, 62]]] },
  { id: "any", name: k("Any instrument or voice"), tunings: [[k("Every note"), []]] },
];
