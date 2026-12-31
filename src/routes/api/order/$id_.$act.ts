import { createFileRoute } from "@tanstack/react-router";
import { dropGift, setGift } from "@/server/gift.server";
import { email, json, read, safely, z } from "@/server/http.server";
import { nudge } from "@/server/jobs.server";
import { askRefund, find, fixEmail, needsAddress, setAccount, setReminders, tokenOf, view } from "@/server/orders.server";
import { give, take } from "@/server/practice.server";
import { canReview, dropReview, setReview, tooMuch } from "@/server/reviews.server";

const token = z.string().max(100);
const line = (max: number) => z.string().max(max).transform((s) => s.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\s]+/gu, " ").trim()).default("");
const SHAPES = {
  details: z.object({ token, email }),
  email: z.object({ token, email, proof: z.string().max(40) }),
  refund: z.object({ token, reason: z.enum(["It hasn't arrived", "It doesn't work", "I changed my mind"]), note: z.string().trim().max(1000), to: z.string().trim().max(120).default("") }),
  reminders: z.object({ token, on: z.boolean() }),
  review: z.object({ token, stars: z.number().int().min(1).max(5), text: line(600), name: line(30) }),
  unreview: z.object({ token }),
  gift: z.object({ token, to: line(40), from: line(40), note: line(240) }),
  ungift: z.object({ token }),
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
    else if (params.act === "review") {
      if (!canReview(o)) return json({ error: "used" }, 409);
      const { secret } = await view(o);
      if (tooMuch(`${input.name} | ${input.text}`, secret)) return json({ error: "private" }, 400);
      await setReview(o, input as { stars: number; text: string; name: string });
    }
    else if (params.act === "unreview") await dropReview(o);
    else if (params.act === "gift") {
      if (!["paid", "preparing", "delivered"].includes(o.status)) return json({ error: "used" }, 409);
      if (tooMuch(`${input.to} | ${input.from} | ${input.note}`)) return json({ error: "private" }, 400);
      await setGift(o, input as { to: string; from: string; note: string });
    }
    else if (params.act === "ungift") await dropGift(o);
    else if (params.act === "refund") { if (needsAddress(o, input.to)) return json({ error: "address" }, 400); if (!(await askRefund(o, input.reason, input.note, input.to))) return json({ error: "used" }, 409); }
    else { const r = await fixEmail(o, input.email, input.proof); if (r !== "ok") return json({ error: r }, r === "busy" ? 429 : 409); }
    nudge();
    // A corrected address comes with a new key. Whoever got the first email can't open the order any more.
    const token = params.act === "email" ? tokenOf({ ...o, email_fixed: true }) : input.token;
    return json({ ...(await view((await find(params.id, token))!)), ...(token === input.token ? {} : { token }) }, 200, await give(request, params.id));
  }) } },
});
