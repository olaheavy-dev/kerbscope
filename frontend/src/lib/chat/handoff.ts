import type { HelpTopic } from "@/lib/assistant/topics";
import type { CarPair } from "@/lib/compare/pair";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";

export type ToolTopic = Exclude<HelpTopic, "History">;

/** What another page asks the chat to do about one car: a question, or a card to open. Or two cars to compare. */
export type ChatRequest =
  | ({ audit: VehicleAuditResponse; pair?: undefined } & (
      { question: string; topic?: undefined } | { topic: ToolTopic; question?: undefined }
    ))
  | { pair: CarPair };

// It stays in this tab's memory, so a question or a plate never goes into an address or into storage.
let waiting: { request: ChatRequest; sentAt: number } | null = null;

/** Older than this, the person went somewhere else first, and no longer expects the chat to ask it. */
const EXPIRES_AFTER_MS = 30_000;

export function sendToChat(request: ChatRequest): void {
  waiting = { request, sentAt: Date.now() };
}

/** Gives the request once, so that coming back to the chat later does not ask again. */
export function takeChatRequest(): ChatRequest | null {
  const found = waiting;
  waiting = null;
  return found && Date.now() - found.sentAt < EXPIRES_AFTER_MS ? found.request : null;
}
