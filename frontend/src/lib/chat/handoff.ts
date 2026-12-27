import type { HelpTopic } from "@/lib/assistant/topics";
import type { CarPair } from "@/lib/compare/pair";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";

export type ToolTopic = Exclude<HelpTopic, "History">;

/** What another page asks the chat to do about one car: a question, or a card to open. Or two cars to compare. */
export type ChatRequest =
  | ({ audit: VehicleAuditResponse; pair?: undefined } & (
      { question: string; topic?: undefined } | { topic: ToolTopic; question?: undefined }
    ))
  | { pair: CarPair }
  /** From a link that is about no car. The chat uses the car that it knows. */
  | { audit?: undefined; pair?: undefined; question?: undefined; topic: ToolTopic };

/** The addresses of the cards that have a link of their own. */
export const TOOL_ADDRESS = { Quote: "#quote", Rights: "#rights" } as const;

// It stays in this tab's memory, so a question or a plate never goes into an address or into storage.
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
export function takeAddressRequest(): ChatRequest | null {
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
