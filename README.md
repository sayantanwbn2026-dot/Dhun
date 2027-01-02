# Dhun

A shop for 1, 3 and 12 months of Spotify Premium at India's price. "Dhun" is a working name.

| Page | What it is |
| --- | --- |
| `/` | Front page: the product, the plans, one way to buy |
| `/premium` | What is in the plan, what isn't, and the day it ends |
| `/checkout` | Checkout: contact, payment, one button. On other pages it opens over the page |
| `/order/ID?t=KEY` | A buyer's order: status, code, refund request |
| `/sign-in`, `/account` | An account with orders, saved music and settings. Buying never needs one |
| `/side-b` | Side B's start page: pick a tool, go on with a project, start a new one or open a file |
| `/studio` | The studio: tracks, instruments, recording, your own songs, and WAV, M4A or MIDI to keep |
| `/guitar` | The guitar processor: amps, pedals, patches and MIDI foot control |
| `/splitter` | Takes a song apart into vocals, drums, bass, guitar, piano and the rest |
| `/tuner` | A tuner for nine kinds of instrument |
| `/plans`, `/how-it-works`, `/refunds`, `/questions` | One page for each link in the menu |
| `/orders` | A lost order link, sent again to the buyer's own address |
| `/help` | Ways to get help, and a form that writes to the desk |
| `/about`, `/terms`, `/privacy` | Who runs the shop, the rules, and what is kept and why |
| `/admin` | For the owner: change anything on the site. Only words, pictures, prices and design |
| `/dashboard` | For the owner: orders, chats, customers and how the business is doing |
| `/desk` | For staff: waiting orders, deliver, refund |

## Run it

```
npm install
npm run dev -- --port 5174
```

The shop starts in **test mode**. Payments are pretend: a sample card is already filled in, no real one can be typed, and emails are written to `.data/mail` instead of being sent. While developing, a menu under the button picks what the bank says. On a deployed site, add `#try` to the checkout address to see it. To use the desk in test mode, start the server with `DESK_STAFF=you@example.com` and open the sign-in link from `.data/mail`.

## Edit the site: `/admin`

Words, pictures, prices, countries, colours, menus, sections and whole pages, without code. Every change is a draft until **Publish**.

Getting in, once:

1. In Supabase, open the project `dhun`, then Authentication, Users, **Add user**, **Create new user**. Type an email and a password, leave **Auto Confirm User** on, and create it. The address must not already have an account on the site.
2. Open `/admin` and sign in with them straight away. The first account made this way that signs in becomes the main account. An account made on the website gets in only if the main account adds its address under *Admins*.

To hand the editor to another account, delete the first one in Supabase and do the same again.

- **Pages** are stacks of sections. Add, copy, reorder, hide or delete them. Each has its own words, pictures, layout, background and spacing. A page marked *Project* shows up by itself in every *Projects* section.
- **Whole site** holds the menu and footer, the shop's details and prices, Spotify's prices by country, the design, and *Other words*: every small text from buttons to emails.
- **Earlier versions** keeps the last 40 of every part.

Whether real money can move (`mode`, `provider`, `LIVE_READY`) stays in the code on purpose.

How it works: `src/content/schema.ts` lists every field and cleans whatever is saved, `src/content/blocks` draws the sections, and the database decides who may change what (`supabase/migrations/*_cms.sql`). The starting content came from the code, through `node scripts/seed.mjs`. If the database can't be reached, the site shows the last content it had, or what is in the code.

## The sections that move with the page

Eight sections tell their story as the visitor scrolls past: the falling price and the crate of sleeves (front page), the years and the receipt (plans), the ads cut out (what you get), the delivery email (how it works), the map of prices and the words that light up (about). The buying bar and the large name at the foot move too, on every page. All of them are edited at `/admin` like any other section, and the last two have a switch under *Menu and footer*.

One file each in `src/components/scenes`, with their styles in `src/styles/scenes.css`. `src/components/ui/useProgress.ts` measures how far the page is through a section and hands it to the styles as `--p`, from 0 to 1. Without scripts, and for people who ask for less motion, a section stands still, takes no extra height and shows its finished picture: keep it so in any new one.

The numbers in them are never typed. Values such as `{keep}` or `{years}` are worked out in `src/content/say.tsx` from the prices in *Shop and prices* and *What Spotify charges*, and `src/content/values.ts` holds what the editor calls them.

## Side B

Four music tools in the browser, with a start page of their own at `/side-b` and one bar and menu for all of them (`src/side`). Nothing a visitor loads, plays or records ever leaves their device.

### The start page and projects

Projects live in the visitor's browser (`src/sideb/library.ts`). Each keeps its own name, sounds and undo. A project can also be saved to an account or as a file.

### The studio, `/studio`

Every sound is made by the browser itself: no sample packs.

- **Layers** play together. Each holds blocks of notes, a beat, or the visitor's own song. Blocks can be moved, split, linked, faded and muted, one or many at a time.
- **The rail** on the left names every part of the studio. *Sounds* (`B`), *Loops*, *Effects* and *Files* open one drawer with what can be added: press a name to hear it, then press the plus or drag it onto the song. *Waves*, *Record* and *Mixer* open in the editor's place. A phone has the rail along the bottom.
- **The song** is in the middle. The buttons right above it work on the picked block, and the three dots beside a layer's name work on the layer.
- **The editor** has a tab each for notes or beats, ideas, playing by hand, sound and effects, and automation. Sound and effects are one path of boxes, from the instrument through every effect. **Mixer** (`X`) has the levels, and its *Master* opens the same path for the whole piece.
- **Play** has keys or pads, *Waves* (`W`) and *Strings*. Dragging on either stays in key and in time, and is written down as notes.
- **Record** (`I`) records a voice or an instrument through a sound card or a microphone, after one bar of clicks, onto the bar the line is in. Over a loop every round is a take. **Measure** plays clicks and listens for them, so recordings line up with the beat on any sound card.
- **Helpers** write a whole piece in one of twelve styles, a beat, chords, a bass that follows them or a tune, and lay a loop out as a song. All of it lands as ordinary notes.
- **Guide** (the question mark) is a ten-step tour on the real controls, and a help book.
- **Export** gives a WAV, one WAV per layer, MIDI, or a project file that opens again on any device. A link holds the whole piece, except a visitor's own sounds.

How it works: `src/sideb/model.ts` says what a piece is, `studio.ts` changes it, `player.ts` plays it, and `bounce.ts` turns it into a file through the same desk (`sound/desk.ts`), so a download sounds like what was heard. `make.ts` holds the helpers, `view/Device.tsx` the path of the sound, `view/Surface.tsx` the water and the strings, and `view/Guide.tsx` the tour and the book. `recipe.ts` packs a piece into text for links and accounts. When a piece gains something new, add a version there and keep reading the old ones: people's saved music depends on it. `tests/sideb.test.mjs` checks that.

Recording lives in `input.ts` (what is plugged in), `engine/tape.js` (runs on the audio clock and stamps every sample) and `engine/take.ts` (cuts it to the beat). `server.mjs` lets `/studio`, `/guitar` and `/tuner` use the microphone and no other page. A browser decides that when a page loads, so links to Side B's tools always load them afresh: keep `reloadDocument` on any new one.

### The song splitter, `/splitter`

Reads almost any sound or video file (`src/split/decoder`), then separates it with the open model HT Demucs in a worker (`src/split/engine`), on the graphics card where the browser allows it and on the processor otherwise. The page is closed off from other sites by two headers in `server.mjs`, which is what lets it use every core. The six parts always add up to the song again. The model is 28 MB in `public/split`; the licences are in `public/split/licences.txt` and have to stay there.

### The tuner, `/tuner`

`src/rig/tuner.ts` finds the note, for this page and for the guitar processor. `src/tuner/tunings.ts` holds the instruments and tunings.

## Before you take real money

In live mode a single empty value keeps checkout closed, and the server log lists what is missing. Details that are still empty show in square brackets.

1. **Fill in Shop and prices at `/admin`:** a price for each plan (the current ones are drafts), then *These prices are final*; the registered business name; delivery; the refund rule; help; policies.
2. **Connect a payment company** that has approved this business, in two files: `src/server/pay/live.server.ts` and `src/shop/pay/live.ts`. Add its domains to `CSP_PAYMENT` in `server.mjs`. Then set `LIVE_READY = true`.
   **Crypto alone is enough to open.** Leave `provider` on "mock", set `cryptoProvider: "live"` and the two `NOWPAYMENTS_` keys, and skip `LIVE_READY`. Cards then stay hidden, and no page mentions them, until a card company is connected.
3. **Set the environment values** in `.env.example` on the server. Never commit them.
4. Set `provider: "live"` and `mode: "live"` in `src/config.ts`, build, and ask `/api/health` with `Authorization: Bearer` and your `JOBS_KEY`. `payments` should say `up`. Without the key it says only whether the site works.
5. Buy one plan yourself, deliver it from the desk, and refund it.

## Accounts: turn on sign-in

Buying never needs an account. An account keeps someone's orders and Side B music together.
The tables are already in the Supabase project `dhun` (`supabase/migrations`). These steps are left, and only the owner can do them:

1. **Google.** In Google Cloud Console, set up the OAuth consent screen (External, scopes `openid`, `email`, `profile`), then create an OAuth client of type *Web application*.
   Authorised redirect URI: `https://tqjkqhgzcxggsxnumlox.supabase.co/auth/v1/callback`. Publish the consent screen, or only listed test users can sign in.
2. **Supabase, Authentication, Sign In / Providers, Google.** Switch it on and paste the client ID and secret there. They never go in this code.
3. **Supabase, Authentication, URL Configuration.** Site URL: your site. Redirect URLs: `https://your-domain/**` and `http://localhost:5174/**`. The links in the emails and Google both come back through these.
4. **Make the main account.** In Supabase, Authentication, Users, *Add user*, with *Auto Confirm User* ticked. The first account made this way that signs in at `/admin` runs the shop, and is the only one that can add other admins (at `/admin`, *Admins*) or remove them. It is never a customer: it can't be blocked, deleted from the website or written to in the chat. The same sign-in opens `/dashboard` for the business and `/admin` for the website. To move it to another address, run `delete from private.editors where main` in the SQL editor and sign in at `/admin` with the new account.
5. **Email and password.** Supabase's own sender is only for trying things out: it sends a couple of emails an hour for the whole site, then none, and may refuse addresses outside your team. Connect an email service before customers sign up. Under Authentication, Emails, SMTP Settings, add one (Resend, Brevo, Postmark or similar).
   The standard emails work as they are: the link in *Confirm signup* signs people in, and the one in *Reset password* lets them choose a new one. In another browser than the one that asked, they confirm or save and then sign in with the password, so nobody can be led into someone else's account.
   If you would rather send a code, put `<p>Your code: <strong>{{ .Token }}</strong></p>` in both templates. People type it under *My email has a code*. (Newer projects on the free plan can only change templates after an email service is connected.)
   Keep **Confirm email** on. If it is ever switched off, this site closes email sign-in by itself, because anyone could then claim someone else's address and see their orders.

Until steps 1 to 3 are done, the Google button says it isn't open yet. Until step 5 is done, new accounts by email can't be made. Buying works either way.

How it is kept safe: tokens stay in cookies that scripts can't read, the database itself decides who sees which row, only the main account can add or remove admins and nobody can remove it from the website, the main account's cookies are sent from this site's own pages only and end after two weeks, and the server holds no secret Supabase key.
`/privacy` says what is kept and why. Have it checked against the law where you sell.

## Run the shop: `/dashboard`

Signing in with the main account lands here. The account menu on the site has a *Dashboard* link too. `/admin` only edits the website.

- **Overview**: what waits for you, then revenue, orders, refunds and disputes against the period before, a chart, and where the money comes from. It can be filtered by time, plan and country, and downloaded. Days follow the clock of the person looking. Money in different currencies is never added together.
- **Orders**, **Chats**, **Customers**: find anyone, see everything about one order or person on one page, answer with saved replies, deliver, refund.
- **Renewals**: plans that end soon and people who didn't come back. One reminder a plan, whoever sends it first: you, or the shop a week before. Nobody who switched reminders off gets one.
- **Checkout**: how many people open the checkout, press pay and finish, and where the rest stop. It is counted without anything that points to a person.
- **Profit**: what is left after what each plan costs you and what the payment company takes. You type those in, and only you see them.
- **Automatic delivery**: add codes, and each goes out by itself the moment an order is paid. Held orders and refund requests wait for a person. One code never goes to two buyers.
- **Team**: people who may help with orders at `/desk`. Taking someone off locks them out at once. **Activity** shows who did what.

The orders are in the shop's own database, so the numbers start when `DATABASE_URL` is set. Until then a practice shop on Vercel says so and shows no numbers.
How it works: `src/dash` draws it, `src/server/dash.server.ts` answers it. Every question first asks Supabase whether the main account is calling. The tables are in `migrations/005_dashboard.sql` and `supabase/migrations/20261230090000_dashboard.sql`.

## The chat, the customers and the helpers

- **The chat** opens from the top bar of every shop page, and is on `/help`. Everything lands under Chats at `/dashboard`. It lives in Supabase (`private.chats`). Someone signed in has their account's chat. A guest has the one whose secret is in a cookie no script can read, and takes it along when they sign in. The database keeps only a fingerprint of that secret. It can be switched off under Menu and footer.
- **Customers** are everyone with an account: search, labels, private notes, their orders and chat, block, sign out everywhere, delete, and a download of one person or of the list.
- **Helpers** on the team list, or in `DESK_STAFF`, get in at `/desk` with a link by email. They see orders and nothing else.
- The rules are functions in `supabase/migrations/20261229090000_main_account_and_chat.sql`. Every one that shows more than a visitor's own things asks first whether the main account is calling.

## Build and serve

```
npm run build
npm start
```

`server.mjs` serves the build with security headers on `PORT` (3000 if not set). Put it behind a proxy or CDN that handles HTTPS, and set `IP_HEADER` to the header that proxy writes the visitor's address in, or every visitor shares one rate limit. Database changes in `migrations/` are applied at start.

## On Vercel

Every push to `main` deploys. `scripts/vercel.mjs` packs the site, and `server.mjs` runs as one function in Mumbai.
Set these under Project, Settings, Environment Variables, then redeploy:

- `DATABASE_URL`: Supabase, Connect, *Transaction pooler* address, with the database password in it. **Real orders need it.** Until it is there the shop can only practise: Vercel runs many copies of the site, and a test order is remembered by nothing but the browser tab it was made in (`src/server/practice.server.ts`). The tables are made on the first visit.
- `APP_SECRET`: 64 random characters. Keep it the same, or old order links stop working.
- `CRON_SECRET`: random characters, for the daily clean-up. For emails that go out on time on a quiet day, call `/api/jobs` every minute from a scheduler with `Authorization: Bearer` and this value.
- `SITE_URL`: only once you have your own domain.

## Tests

```
npm run build
npm test
```

The account, dashboard, editor, content and database tests start everything they need, with a stand-in for Supabase, and never touch the real project. The money and desk tests (`server.test.mjs`, `desk.test.mjs`) use a site that is already running: `BASE`, `DATA_DIR`, `APP_SECRET` and `DESK_STAFF` tell them which one, and have to match its own values. The desk tests are skipped without `DESK_STAFF`. `pages.test.mjs` uses it too: start it with `SUPABASE_URL=http://127.0.0.1:9`, so it shows what it ships with and not what the owner has published.

## How payments stay correct

- The server sets the price. Whatever the browser sends is ignored.
- An order is paid only when a signed message from the payment company, or a direct check with it, says so.
- Pressing pay twice, reloading or losing the connection leads back to the same order.
- A payment of the wrong amount is held for a person to look at.
- Card numbers never reach this server. Codes are stored encrypted and never put in emails.
