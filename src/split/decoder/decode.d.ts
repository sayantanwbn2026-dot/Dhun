/** The decoder built from dec.c. See README.md beside it. */
type Decoder = { HEAPU8: Uint8Array; HEAPF32: Float32Array; UTF8ToString(at: number): string; _opens(size: number): 0 | 1 | 2 | 3 | 4; _lasts(): number; _names(): number; _next(): number; _buf(): number; _shut(): void };
export default function make(how: { locateFile?: () => string; wasmBinary?: ArrayBuffer | Uint8Array; pull: (to: number, at: number, n: number) => number }): Promise<Decoder>;
