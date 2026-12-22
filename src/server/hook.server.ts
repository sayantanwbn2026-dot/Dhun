import { json } from "./http.server";
import { nudge } from "./jobs.server";
import { receive, work } from "./orders.server";
import { pay } from "./pay/index.server";

/** Check, store, answer. The work happens after the answer has gone. */
export async function hook(request: Request) {
  let event;
  try { event = await pay.verifyWebhook(request); } catch { return json({ error: "signature" }, 400); }
  await receive(event);
  setImmediate(() => void work(event.paymentId).then(nudge, (e) => console.error("[webhook]", e.message)));
  return json({ received: true });
}
