import type { ReactNode } from "react";
import { useContent } from "@/content/store";
import { openChat } from "./store";

/** A link to a person. It opens the chat where someone is, and leads to the Help page when the chat button is switched off. */
export function Ask({ about, children }: { about?: string; children: ReactNode }) {
  return useContent().site.chat ? <button type="button" className="link" onClick={() => openChat(about)}>{children}</button> : <a className="link" href="/help#write">{children}</a>;
}
