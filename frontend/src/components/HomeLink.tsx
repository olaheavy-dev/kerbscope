"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { CHAT_ADDRESS, leaveChatAddress } from "@/lib/chat/useChatStep";

/** A link to the home page that is also on the chat. There it goes back to the home step, and adds none. */
export function HomeLink({ className, children }: { className: string; children: ReactNode }) {
  return (
    <Link
      href="/"
      className={className}
      onNavigate={(event) => {
        if (window.location.pathname !== CHAT_ADDRESS) return;
        event.preventDefault();
        leaveChatAddress();
      }}
    >
      {children}
    </Link>
  );
}
