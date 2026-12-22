# Dhun

A shop for 1, 3 and 12 months of Spotify Premium at India's price. "Dhun" is a working name.

| Page | What it is |
| --- | --- |
| `/` | Front page: the product, the plans, one way to buy |
| `/premium` | Everything in the plan |
| `/checkout` | Checkout. On other pages it opens over the page |
| `/order/ID?t=KEY` | A buyer's order: status, code, refund request |
| `/desk` | For staff: waiting orders, deliver, refund |
| `/side-b` | The playable record |

## Run it

```
npm install
npm run dev -- --port 5174
```

The shop starts in **test mode**. Payments are pretend (card `4242 4242 4242 4242`, any future date, any code), the menu under the order picks what happens next, and emails are written to `.data/mail` instead of being sent. To use the desk in test mode, start the server with `DESK_STAFF=you@example.com` and open the sign-in link from `.data/mail`.

## Before you take real money

Every business value is in `src/config.ts`. Anything still empty shows in square brackets in test mode. In live mode a single empty value keeps checkout closed, and the server log lists what is missing.

1. **Fill in `src/config.ts`:** prices for each plan (the current ones are drafts), then `pricesConfirmed: true`; `legalName`; `delivery` (method, promise, hours); `refundShort`, `refundLine`, `earlyEndLine`; `support`; `links`.
2. **Connect a payment company** that has approved this business, in two files: `src/server/pay/live.server.ts` and `src/shop/pay/live.ts`. Add its domains to `CSP_PAYMENT` in `server.mjs`. Then set `LIVE_READY = true`.
3. **Set the environment values** in `.env.example` on the server. Never commit them.
4. Set `provider: "live"` and `mode: "live"`, build, and open `/api/health`. `payments` should say `up`.
5. Buy one plan yourself, deliver it from the desk, and refund it.

## Build and serve

```
npm run build
npm start
```

`server.mjs` serves the build with security headers on `PORT` (3000 if not set). Put it behind a proxy or CDN that handles HTTPS, and set `IP_HEADER` to the header that proxy writes the visitor's address in, or every visitor shares one rate limit. Database changes in `migrations/` are applied at start.

## Tests

With the site running:

```
npm test
```

`BASE`, `DATA_DIR`, `APP_SECRET` and `DESK_STAFF` tell the tests which server to use. They have to match the server's own values. The desk tests are skipped without `DESK_STAFF`.

## How payments stay correct

- The server sets the price. Whatever the browser sends is ignored.
- An order is paid only when a signed message from the payment company, or a direct check with it, says so.
- Pressing pay twice, reloading or losing the connection leads back to the same order.
- A payment of the wrong amount is held for a person to look at.
- Card numbers never reach this server. Codes are stored encrypted and never put in emails.
