import { createFileRoute } from "@tanstack/react-router";
import { signedIn } from "@/server/auth.server";
import { supa } from "@/server/supa.server";
import { json, read, safely, z } from "@/server/http.server";
import { under } from "@/server/orders.server";

export type Beat = { id: string; name: string; recipe: string; created_at: string };
const Shape = z.union([
  z.object({ name: z.string().max(200).transform((s) => s.replace(/\p{C}/gu, "").trim().slice(0, 40)).pipe(z.string().min(1)), recipe: z.string().min(24).max(32_000).regex(/^[\w-]+$/) }),
  z.object({ remove: z.uuid() }),
]);
export const Route = createFileRoute("/api/beats")({
  server: { handlers: {
    GET: ({ request }) => safely("beats", () => signedIn(request, async (s) => {
      const r = await supa<Beat[]>("/rest/v1/beats?select=id,name,recipe,created_at&order=created_at.desc&limit=100", { token: s.token });
      return r.status === 200 ? json({ beats: r.body }) : json({ error: "server" }, 500);
    }), false),
    POST: ({ request }) => safely("beats", async () => {
      const input = await read(request, Shape, 34_000);
      if (input instanceof Response) return input;
      return signedIn(request, async (s) => {
        if (!s.me.completed_at && !s.me.owner) return json({ error: "welcome" }, 403);
        if (!(await under(`beats:${s.me.id}`, 60, 10))) return json({ error: "busy" }, 429);
        if ("remove" in input) { await supa(`/rest/v1/beats?id=eq.${input.remove}`, { method: "DELETE", token: s.token }); return json({ ok: true }); }
        const r = await supa<Beat[] & { message?: string }>("/rest/v1/beats?select=id,name,recipe,created_at", { token: s.token, body: input, prefer: "return=representation" });
        if (r.status === 201) return json({ beat: r.body[0] });
        return json({ error: r.body?.message === "beat_limit" ? "full" : "server" }, r.body?.message === "beat_limit" ? 409 : 500);
      });
    }, false),
  } },
});
