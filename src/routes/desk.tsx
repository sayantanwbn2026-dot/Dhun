import { useCallback, useEffect, useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Desk as List } from "@/dash/Cards";
import { SHOP } from "@/config";
import { send } from "@/shop/api";

export const Route = createFileRoute("/desk")({
  head: () => ({ meta: [{ title: `Desk | ${SHOP.brand}` }, { name: "robots", content: "noindex" }] }),
  component: Desk,
});

/** Orders, for people the main account lets help. They get in with a link by email and see nothing else. */
function Desk() {
  const [who, setWho] = useState(""), [state, setState] = useState<"look" | "login" | "sent" | "enter" | "in">("look"), [said, setSaid] = useState("");
  const out = useCallback(() => setState((s) => (s === "enter" || s === "sent" ? s : "login")), []);
  const look = useCallback(async () => {
    const r = await fetch("/api/desk").catch(() => null);
    if (!r) return setSaid("We couldn't reach the shop. Try again.");
    if (r.status === 401) return out();
    const d = (await r.json()) as { who: string; owner: boolean };
    // The main account has the orders beside its customers and chats.
    if (d.owner) return location.replace("/dashboard?at=orders");
    setWho(d.who); setState("in");
  }, [out]);
  useEffect(() => { if (location.hash.startsWith("#enter=")) setState("enter"); else void look(); }, [look]);
  const login = async (body: object, next: "sent" | "in") => {
    const r = await send("/api/desk/login", body).catch(() => null);
    if (r?.status === 200) { setSaid(""); if (next === "in") { history.replaceState(null, "", "/desk"); void look(); } setState(next === "in" ? "look" : "sent"); }
    else { setSaid(next === "in" ? "This link has been used or is too old. Ask for a new one." : "Try again in a few minutes."); if (next === "in") setState("login"); }
  };
  return (
    <main className="desk"><header><h1 className="title">{SHOP.brand} desk</h1>{state === "in" && <p className="quiet">{who}</p>}</header>
      {state === "in" ? <List out={out} /> : state === "sent" ? <p>If that address is on the staff list, a sign-in link is on its way.</p> : state === "enter" ? <button className="btn" onClick={() => void login({ link: location.hash.slice(7) }, "in")}>Sign in</button> : state === "login" ? <>
        <form className="desk-acts" onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); void login({ email: String(new FormData(e.currentTarget).get("email")) }, "sent"); }}>
          <div className="co-field"><label htmlFor="staff">Staff email</label><input id="staff" name="email" type="email" autoComplete="email" required /></div><button className="btn">Send a link</button></form>
        <p className="desk-main"><a className="link" href="/dashboard?at=orders">I run this shop. Sign in to the main account</a></p></> : null}
      <p className="co-err" role="alert">{said}</p>
    </main>
  );
}
