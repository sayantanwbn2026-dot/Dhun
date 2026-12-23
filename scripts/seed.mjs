// Writes the site's starting content as SQL, so /admin opens on what is on the site:
//   node scripts/seed.mjs > supabase/migrations/<time>_cms_seed.sql
// It only fills in what isn't there. Content already in the database is never touched.
import { schema } from "./schema.mjs";

const { DOCS, FIXED, cleanDoc, same, startOf } = await schema();
const rows = [...DOCS, ...FIXED.map((n) => `page:${n}`)].map((id) => {
  const body = startOf(id), text = JSON.stringify(body);
  if (!same(cleanDoc(id, JSON.parse(text)), body)) throw new Error(`${id} doesn't survive its own rules`);
  if (text.includes("$seed$")) throw new Error(`${id} holds the quote mark this file uses`);
  return `  ('${id}', $seed$${text}$seed$)`;
});
process.stdout.write(`-- What the website said before /admin existed, so it is all there to edit.
-- Made by scripts/seed.mjs. Nothing that is already in the database is changed.

insert into public.cms_live (id, body) values
${rows.join(",\n")}
on conflict (id) do nothing;
`);
