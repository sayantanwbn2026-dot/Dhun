import { Link } from "@tanstack/react-router";
import type { Plan } from "@/config";

/** The printed sheet inside the sleeve: what you get, and what you don't. */
export function Insert({ plan }: { plan: Plan }) {
  const inside = [
    ["Music without ads", "Play any song, in any order, with no breaks."],
    ["Downloads", "Save music to your phone and play it with no signal."],
    ["Audio up to about 320 kbps", "Spotify's Very High setting."],
    ["One account", `The one-person plan, for ${plan.label}.`],
  ];
  const outside = [
    ["Duo, Family or Platinum", "This is the one-person plan, called Premium Standard in India."],
    ["A renewal", "When the time is up, it stops. Buy again only if you want to."],
    ["Spotify's approval", "Its terms say a plan is for the country you live in and can't be resold, so it can end the plan early."],
  ];
  return (
    <section className="insert" aria-label="What you get">
      <div className="insert-part">
        <h2 className="head">In the sleeve</h2>
        <ul>{inside.map(([t, d]) => <li key={t}><h3 className="title">{t}</h3><p>{d}</p></li>)}</ul>
      </div>
      <div className="insert-part" data-out>
        <h2 className="head">Not in the sleeve</h2>
        <ul>{outside.map(([t, d]) => <li key={t}><h3 className="title">{t}</h3><p>{d}</p></li>)}</ul>
      </div>
      <p className="insert-end title">
        If Spotify ends it early, we refund the time you didn't get.{" "}
        <Link className="link" to="/" hash="refunds" search={(prev) => prev}>See how much</Link>
      </p>
    </section>
  );
}
