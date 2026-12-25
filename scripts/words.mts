import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import ts from "typescript";
import type { Plugin } from "vite";

const SRC = join(import.meta.dirname, "../src"), ID = "\0virtual:words";
/** Finds every w("…") and k("…") in the site's own files, so /admin can list the words that aren't part of a page. */
export function wordsIn(text: string, file = "a.tsx"): string[] {
  const out = new Set<string>();
  const look = (n: ts.Node) => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && (n.expression.text === "w" || n.expression.text === "k") && n.arguments[0]) take(n.arguments[0]);
    ts.forEachChild(n, look);
  };
  // w(late ? "This is late" : "On its way") holds two.
  const take = (a: ts.Expression) => { if (ts.isStringLiteralLike(a)) { if (/\p{L}/u.test(a.text)) out.add(a.text); } else if (ts.isConditionalExpression(a)) { take(a.whenTrue); take(a.whenFalse); } else if (ts.isParenthesizedExpression(a)) take(a.expression); };
  look(ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  return [...out];
}
export const words = () => readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && !/^(admin|dash)[/\\]/.test(f) && !f.endsWith(".gen.ts")).sort()
  .map((f) => ({ file: relative(".", f).split(sep).join("/"), words: wordsIn(readFileSync(join(SRC, f), "utf8"), f) })).filter((f) => f.words.length);
export const wordList = (): Plugin => ({ name: "word-list", resolveId: (id) => (id === "virtual:words" ? ID : null), load: (id) => (id === ID ? `export default ${JSON.stringify(words())}` : null) });
