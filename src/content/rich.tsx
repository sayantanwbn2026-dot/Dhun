import { Fragment, type ReactNode } from "react";
import { Go } from "./Go";
import { useSubheading } from "./look";

/*
  Longer text is kept as plain writing with a few marks: a blank line between
  paragraphs, "## " for a small heading, "- " or "1. " for lists, **strong**,
  *slanted* and [words](/where). It is drawn as elements, never as HTML, so
  nothing typed in /admin can turn into code.
*/
const MARK = /\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
export const goodLink = (to: string) => /^(\/(?!\/)[^\s]*|https:\/\/[^\s]+|mailto:[^\s@]+@[^\s@]+|tel:\+?[\d ()-]+)$/.test(to);
export function inline(text: string): ReactNode {
  const out: ReactNode[] = []; let at = 0, n = 0;
  for (const m of text.matchAll(MARK)) {
    if (m.index > at) out.push(text.slice(at, m.index));
    out.push(m[1] ? <strong key={n++}>{inline(m[1])}</strong> : m[2] ? <em key={n++}>{inline(m[2])}</em> : goodLink(m[4]) ? <Go key={n++} className="link" to={m[4]}>{m[3]}</Go> : m[3]);
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out.map((o, i) => <Fragment key={i}>{o}</Fragment>);
}
const LIST = /^(- |\d+\. )/;
export function Rich({ text }: { text: string }) {
  const S = useSubheading();
  return <>{text.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean).map((b, i) => {
    const lines = b.split("\n");
    if (b.startsWith("## ")) return <S key={i} className="title">{inline(b.slice(3))}</S>;
    if (lines.every((l) => LIST.test(l))) { const Tag = b.startsWith("- ") ? "ul" : "ol"; return <Tag key={i}>{lines.map((l, j) => <li key={j}>{inline(l.replace(LIST, ""))}</li>)}</Tag>; }
    return <p key={i}>{lines.map((l, j) => <Fragment key={j}>{j > 0 && <br />}{inline(l)}</Fragment>)}</p>;
  })}</>;
}
