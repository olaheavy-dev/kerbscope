"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { sendToChat, TOOL_ADDRESS } from "@/lib/chat/handoff";
import { CHAT_ADDRESS } from "@/lib/chat/useChatStep";

/** A link that opens a card in the chat. The address names the card, so a new tab does the same. */
export function ToolLink({
  topic,
  className,
  children,
}: {
  topic: keyof typeof TOOL_ADDRESS;
  className: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={`/${TOOL_ADDRESS[topic]}`}
      className={className}
      onNavigate={(event) => {
        // The chat is already on the screen, and must keep its conversation.
        if (!["/", CHAT_ADDRESS].includes(window.location.pathname)) return;
        event.preventDefault();
        if (sendToChat({ topic })) return;
        // The error page can be here in place of the chat. A new load starts the chat again.
        window.history.replaceState(null, "", `/${TOOL_ADDRESS[topic]}`);
        window.location.reload();
      }}
    >
      {children}
    </Link>
  );
}
