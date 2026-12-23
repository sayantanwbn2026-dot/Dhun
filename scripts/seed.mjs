// Writes the site's starting content as SQL, so /admin opens on what is on the site:
//   node scripts/seed.mjs > supabase/migrations/<time>_cms_seed.sql
// It only fills in what isn't there. Content already in the database is never touched.
//
// When the starting content itself changes, name the parts that may move on and
// the md5 of what they said until now. A part the owner has edited has another
// md5 by then, so it stays as the owner left it:
//   node scripts/seed.mjs site=<md5> page:home=<md5> > part.sql
import { schema } from "./schema.mjs";

const { DOCS, FIXED, cleanDoc, same, startOf } = await schema();
const until = process.argv.slice(2).map((a) => a.split("="));
const quoted = new Map([...DOCS, ...FIXED.map((n) => `page:${n}`)].map((id) => {
  const body = startOf(id), text = JSON.stringify(body);
  if (!same(cleanDoc(id, JSON.parse(text)), body)) throw new Error(`${id} doesn't survive its own rules`);
  if (text.includes("$seed$")) throw new Error(`${id} holds the quote mark this file uses`);
  return [id, `$seed$${text}$seed$`];
}));
const moves = until.map(([id, was]) => {
  if (!quoted.has(id) || !/^[0-9a-f]{32}$/.test(was ?? "")) throw new Error(`${id} isn't a part of the site, or its md5 is missing`);
  return `update public.cms_live set body = ${quoted.get(id)}, published_at = now()\n  where id = '${id}' and md5(body::text) = '${was}';`;
});
const rows = [...quoted].map(([id, text]) => `  ('${id}', ${text})`);
const why = moves.length ? `-- Parts nobody has changed at /admin move on to what they say now.
-- Made by scripts/seed.mjs. Anything the owner has edited stays as it is.

${moves.join("\n")}

-- Pages that are new.` : `-- What the website said before /admin existed, so it is all there to edit.
-- Made by scripts/seed.mjs. Nothing that is already in the database is changed.
`;
process.stdout.write(`${why}
insert into public.cms_live (id, body) values
${rows.join(",\n")}
on conflict (id) do nothing;
`);
