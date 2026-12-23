import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useReducedMotion } from "framer-motion";
import { SHOP } from "@/config";
import { Name } from "@/components/ui/Name";
import ColorField from "@/components/hero/ColorField";
import { Record } from "@/components/hero/Record";
import { w } from "@/content/say";

/** The split page: what you do on the left, whose place it is on the right. `only` leaves the right side out where there is no room beside the form. */
export function Split({ corner, words, foot, only, children }: { corner: ReactNode; words?: [string, string]; foot?: ReactNode; only?: boolean; children: ReactNode }) {
  const [art, setArt] = useState<"" | "flat" | "full">(""), reduced = !!useReducedMotion(), [thin, big] = words ?? [w("come"), w("Inside")];
  useEffect(() => {
    const wide = matchMedia("(min-width: 960px)"), set = () => setArt(wide.matches ? "full" : only ? "" : "flat");
    set(); wide.addEventListener("change", set); return () => wide.removeEventListener("change", set);
  }, [only]);
  return (
    <div className="si" data-only={only || undefined}>
      <div className="si-form">
        <header className="si-bar"><Link className="logo" to="/"><Name /></Link><p>{corner}</p></header>
        <main className="si-main">{children}</main>
        <footer className="si-foot">{foot ?? <><span>© {new Date().getFullYear()} {SHOP.brand}</span><Link to="/privacy">{w("Privacy")}</Link></>}</footer>
      </div>
      <aside className="si-art" aria-label={w("About {brand} accounts", { brand: SHOP.brand })}>
        <div className="si-color" aria-hidden="true">{art && <ColorField reduced={reduced} />}</div>
        {art === "full" && <Record reduced={reduced} />}
        <div className="si-say">
          <p className="op-word" aria-hidden="true"><span className="op-thin">{thin}</span><span className="sunrise">{big}</span></p>
          <p className="si-line">{w("Your orders and your beats, *kept in* one place.").split("*").map((t, i) => (i % 2 ? <span key={i}>{t}</span> : t))}</p>
        </div>
        {!only && <div className="si-more">
          <div><h2>{w("Only buying?")}</h2><p>{w("You don't need an account.")} <a className="link" href="/plans">{w("See the plans")}</a></p></div>
          <div><h2>{w("Questions?")}</h2><p>{w("How it works, refunds and more.")} <a className="link" href="/questions">{w("Read the answers")}</a></p></div>
        </div>}
      </aside>
    </div>
  );
}

const ICON = {
  person: <><circle cx="12" cy="8" r="3.8" /><path d="M4.8 20.500c.6-4.3 3.4-6.5 7.2-6.500s6.6 2.2 7.2 6.5" /></>,
  mail: <path d="M3 5.500h18v13H3zM3 6l9 7 9-7" />,
  globe: <><circle cx="12" cy="12" r="8.700" /><path d="M3.300 12h17.400M12 3.300c5 5 5 12.400 0 17.400M12 3.300c-5 5-5 12.400 0 17.400" /></>,
  pin: <><path d="M12 21c-4.600-4.700-6.900-8.200-6.900-11a6.900 6.900 0 0 1 13.800 0c0 2.800-2.300 6.300-6.900 11z" /><circle cx="12" cy="10" r="2.500" /></>,
  phone: <><path d="M7 2.700h10v18.600H7z" /><path d="M10.500 18.300h3" /></>,
};
export const Badge = ({ icon }: { icon: keyof typeof ICON }) => <div className="si-badge" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6">{ICON[icon]}</svg></div>;
