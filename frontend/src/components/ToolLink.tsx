"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { sendToChat, TOOL_ADDRESS } from "@/lib/chat/handoff";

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
        if (window.location.pathname !== "/") return;
        event.preventDefault();
        sendToChat({ topic });
      }}
    >
      {children}
    </Link>
  );
}
