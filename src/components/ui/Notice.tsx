import { useEffect, useState } from "react";
import { useLocation } from "@tanstack/react-router";
import { Go } from "@/content/Go";
import { useSay, w } from "@/content/say";
import { useContent } from "@/content/store";

/** Pages where someone is working or paying. News would only be in the way. */
const QUIET = /^\/(admin|dashboard|desk|checkout|order|gift|account|sign-in|welcome|side-b|studio|guitar|splitter|tuner)(\/|$)/;
const KEY = "notice";
/** One line of news above everything. Closing it lasts until the owner writes another. */
export function Notice() {
  const { site: { notice: n } } = useContent(), say = useSay(), here = useLocation({ select: (l) => l.pathname }), [closed, setClosed] = useState("");
  useEffect(() => { try { setClosed(localStorage.getItem(KEY) ?? ""); } catch { /* it comes back next time */ } }, []);
  const text = say(n.text), on = n.on && !!n.text.trim() && closed !== n.text && !QUIET.test(here);
  if (!on) return null;
  return (
    <aside className="notice" aria-label={w("News")}>
      <p>{n.to ? <Go to={n.to}>{text}</Go> : text}</p>
      <button type="button" aria-label={w("Close")} onClick={() => { setClosed(n.text); try { localStorage.setItem(KEY, n.text); } catch { /* this page only */ } }}><i /><i /></button>
    </aside>
  );
}
