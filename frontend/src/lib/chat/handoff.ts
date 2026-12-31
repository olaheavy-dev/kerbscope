import type { HelpTopic } from "@/lib/assistant/topics";

/** The finance check needs no topic in the API: its button or the words of a question open it, and no AI chooses it. */
export type ToolTopic = Exclude<HelpTopic, "History"> | "Finance";

/** A card that a link on another page asks the chat to open. The chat uses the car that it knows. */
type CardRequest = { topic: ToolTopic | "Credits" };

/** What another part of the website asks the chat: a card, a new check of a saved car, or the box to type in. */
export type ChatRequest = CardRequest | { check: string } | { box: true };

/** The addresses of the cards that have a link of their own. */
export const TOOL_ADDRESS = { Quote: "#quote", Rights: "#rights", Credits: "#credits" } as const;

// It stays in this tab's memory, not in an address or in storage.
let waiting: { request: ChatRequest; sentAt: number } | null = null;

/** Older than this, the person went somewhere else first, and no longer expects the chat to ask it. */
const EXPIRES_AFTER_MS = 30_000;

/** True when the chat is on the screen and has it now. */
export function sendToChat(request: ChatRequest): boolean {
  waiting = { request, sentAt: Date.now() };
  onRequest?.();
  return onRequest !== null;
}

let onRequest: (() => void) | null = null;

/** For a request that comes while the chat is on the screen. Gives back what stops it. */
export function watchChatRequests(listener: () => void): () => void {
  onRequest = listener;
  return () => {
    if (onRequest === listener) onRequest = null;
  };
}

/** The card that the address names. The name then goes, so that a reload does not open the card again. */
export function takeAddressRequest(): CardRequest | null {
  const { hash, pathname, search } = window.location;
  const topic = (Object.keys(TOOL_ADDRESS) as (keyof typeof TOOL_ADDRESS)[]).find(
    (each) => TOOL_ADDRESS[each] === hash,
  );
  if (!topic) return null;
  window.history.replaceState(window.history.state, "", `${pathname}${search}`);
  return { topic };
}

/** Gives the request once, so that coming back to the chat later does not ask again. */
export function takeChatRequest(): ChatRequest | null {
  const found = waiting;
  waiting = null;
  return found && Date.now() - found.sentAt < EXPIRES_AFTER_MS ? found.request : null;
}
