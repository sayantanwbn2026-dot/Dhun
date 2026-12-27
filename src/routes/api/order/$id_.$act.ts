import { createFileRoute } from "@tanstack/react-router";
import { email, json, read, safely, z } from "@/server/http.server";
import { nudge } from "@/server/jobs.server";
import { askRefund, find, fixEmail, needsAddress, setAccount, setReminders, tokenOf, view } from "@/server/orders.server";
import { give, take } from "@/server/practice.server";

const token = z.string().max(100);
const SHAPES = {
  details: z.object({ token, email }),
  email: z.object({ token, email, proof: z.string().max(40) }),
  refund: z.object({ token, reason: z.enum(["It hasn't arrived", "It doesn't work", "I changed my mind"]), note: z.string().trim().max(1000), to: z.string().trim().max(120).default("") }),
  reminders: z.object({ token, on: z.boolean() }),
};
export const Route = createFileRoute("/api/order/$id_/$act")({
  server: { handlers: { POST: ({ request, params }) => safely("order", async () => {
    const shape = SHAPES[params.act as keyof typeof SHAPES];
    if (!shape) return json({ error: "not found" }, 404);
    const input = await read(request, shape as z.ZodType<Record<string, any>>);
    if (input instanceof Response) return input;
    await take(request);
    const o = await find(params.id, input.token);
    if (!o) return json({ error: "not found" }, 404);
    if (params.act === "details") await setAccount(o, input.email);
    else if (params.act === "reminders") await setReminders(o, input.on);
    else if (params.act === "refund") { if (needsAddress(o, input.to)) return json({ error: "address" }, 400); if (!(await askRefund(o, input.reason, input.note, input.to))) return json({ error: "used" }, 409); }
    else { const r = await fixEmail(o, input.email, input.proof); if (r !== "ok") return json({ error: r }, r === "busy" ? 429 : 409); }
    nudge();
    // A corrected address comes with a new key. Whoever got the first email can't open the order any more.
    const token = params.act === "email" ? tokenOf({ ...o, email_fixed: true }) : input.token;
    return json({ ...(await view((await find(params.id, token))!)), ...(token === input.token ? {} : { token }) }, 200, await give(request, params.id));
  }) } },
});
