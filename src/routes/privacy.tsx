import { createFileRoute } from "@tanstack/react-router";
import { CONFIG, SHOP } from "@/config";
import { fill } from "@/shop/money";
import { End } from "@/components/sections/End";
import { SiteBar } from "@/components/ui/SiteBar";

// Describes what this software does. Have it read by someone who knows the law where the business is, then set links.privacy in src/config.ts.
export const Route = createFileRoute("/privacy")({
  head: () => ({ meta: [{ title: `What we keep and why | ${CONFIG.brand}` }, { name: "description", content: `The personal details ${CONFIG.brand} stores, what each is for, and how to remove them.` }] }),
  component: Privacy,
});
const PARTS: [string, string[]][] = [
  ["When you buy", ["Your email address, the plan, the price and the country your connection comes from. We need these to deliver the plan, answer you and send money back.", "If your plan is switched on by hand, the email of your Spotify account. We never ask for your Spotify password.", "Your card number goes straight to the payment company. It never reaches us."]],
  ["When you make an account", ["With Google: your name and email address. We don't get your Google password, contacts or files.", "With an email address: that address and a password. The password is stored scrambled, so nobody here can read it.", "Your country, city and phone number, which you type yourself. We use the phone number only when something about an order needs a call or a message.", "Beats you choose to save on Side B. Songs you open there stay on your device and are never sent to us."]],
  ["Who can see it", ["You, and the people who run this shop. Only the shop's owner can see phone numbers.", "Accounts are stored with Supabase, in Mumbai, India. Google handles signing in if you choose it. A payment company handles paying.", "We don't sell your details or show adverts."]],
  ["Cookies", ["Cookies that keep you signed in, and nothing else. There are no advertising or tracking cookies.", "We count visits to checkout without cookies or anything that points to you."]],
  ["How long, and how to remove it", ["Your account stays until you delete it. You can do that under Settings on your account page, and it works at once. You can download a copy of everything first.", "We keep records of paid orders after that. Orders that were never paid are removed after 30 days."]],
];
function Privacy() {
  return (
    <>
    <SiteBar />
    <main className="doc">
      <h1 className="head">What we keep and why</h1>
      {PARTS.map(([h, lines]) => <section key={h}><h2 className="title">{h}</h2><div>{lines.map((l) => <p key={l}>{l}</p>)}</div></section>)}
      <section><h2 className="title">Ask us</h2><div><p>{fill(SHOP.legalName, "business name")} runs this shop. Write to {fill(SHOP.support.channel, "support contact")} to see, correct or remove what we hold about you.</p></div></section>
    </main>
    <End away />
    </>
  );
}
