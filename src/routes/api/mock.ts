import { createFileRoute } from "@tanstack/react-router";
import { hook } from "@/server/hook.server";
import { APART } from "@/server/env.server";
import { json, read, safely, z } from "@/server/http.server";
import { work } from "@/server/orders.server";
import { mockConfirm, mockOn } from "@/server/pay/mock.server";
import { give, take } from "@/server/practice.server";

// Stands in for the payment company's own address. Not there outside test mode.
const Shape = z.object({ token: z.string().max(200), how: z.enum(["success", "decline", "funds", "bank", "slow", "lost", "late", "twice"]), label: z.enum(["card 4242", "Apple Pay", "Google Pay"]), bank: z.enum(["ok", "fail", "closed"]).optional() });
export const Route = createFileRoute("/api/mock")({
  server: { handlers: { POST: ({ request }) => safely("mock", async () => {
    if (!mockOn()) return json({ error: "off" }, 404);
    const input = await read(request, Shape);
    if (input instanceof Response) return input;
    await take(request);
    const { status, body } = await mockConfirm(input, hook), payment = input.token.split(".")[0];
    if (APART) await work(payment); // the tab takes the finished order along
    return json(body, status, await give(request, payment));
  }) } },
});
