import { plainly } from "./env.server";
import { json } from "./http.server";
import { after, nudge } from "./jobs.server";
import { receive, work } from "./orders.server";
import { pay, type Way } from "./pay/index.server";

/** Check, store, answer. The work happens after the answer has gone. */
export async function hook(request: Request, way: Way = "card") {
  let event;
  try { event = await pay.verifyWebhook(request, way); } catch { return json({ error: "signature" }, 400); }
  await receive(event);
  after(new Promise<void>((go) => setImmediate(go)).then(() => work(event.paymentId)).then(nudge, (e: Error) => console.error("[webhook]", plainly(e))));
  return json({ received: true });
}
