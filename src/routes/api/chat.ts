import { createFileRoute } from "@tanstack/react-router";
import { ChatAsk, readChat, writeChat } from "@/server/chat.server";
import { read, safely } from "@/server/http.server";

export const Route = createFileRoute("/api/chat")({
  server: { handlers: {
    GET: ({ request }) => safely("chat", () => readChat(request), false),
    POST: ({ request }) => safely("chat", async () => { const a = await read(request, ChatAsk); return a instanceof Response ? a : writeChat(request, a); }, false),
  } },
});
