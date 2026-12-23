import { w } from "@/content/say";

/** Stands in for a page that failed. The technical text stays in the browser's own log, where it is of use. */
export function Broken() {
  return (
    <main className="notfound" role="alert">
      <h1 className="head">{w("This page didn't load properly.")}</h1>
      <p><button type="button" className="btn" onClick={() => location.reload()}>{w("Load it again")}</button><a className="link" href="/">{w("Go to the front page")}</a></p>
    </main>
  );
}
