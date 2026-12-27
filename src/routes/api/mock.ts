import { createFileRoute } from "@tanstack/react-router";
import { hook } from "@/server/hook.server";
import { APART } from "@/server/env.server";
import { json, read, safely, z } from "@/server/http.server";
import { work } from "@/server/orders.server";
import { mockChain, mockConfirm, mockOn } from "@/server/pay/mock.server";
import { COIN_IDS } from "@/shop/pay/coins";
import { give, take } from "@/server/practice.server";

// Stands in for the payment company's own address. Not there outside test mode.
const Shape = z.object({ token: z.string().max(200), how: z.enum(["success", "decline", "funds", "bank", "slow", "lost", "late", "twice"]), label: z.enum(["card 4242", "Apple Pay", "Google Pay"]), bank: z.enum(["ok", "fail", "closed"]).optional() });
const Net = z.object({ token: z.string().max(200), step: z.enum(["seen", "short", "done"]), coin: z.enum(COIN_IDS) });
export const Route = createFileRoute("/api/mock")({
  server: { handlers: { POST: ({ request }) => safely("mock", async () => {
    if (!mockOn()) return json({ error: "off" }, 404);
    const input = await read(request, z.union([Net, Shape]));
    if (input instanceof Response) return input;
    await take(request);
    const { status, body } = "step" in input ? await mockChain(input.token, input.step, input.coin, (r) => hook(r, "crypto")) : await mockConfirm(input, hook), payment = input.token.split(".")[0];
    if (APART) await work(payment); // the tab takes the finished order along
    return json(body, status, await give(request, payment));
  }) } },
});
