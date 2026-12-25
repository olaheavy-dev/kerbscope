import type { HelpTopic } from "@/lib/assistant/topics";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";

export type ToolTopic = Exclude<HelpTopic, "History">;

/** What another page asks the chat to do: a question, or a card to open, about one car. */
export type ChatRequest = { audit: VehicleAuditResponse } & (
  { question: string; topic?: undefined } | { topic: ToolTopic; question?: undefined }
);

// It stays in this tab's memory, so a question or a plate never goes into an address or into storage.
let waiting: ChatRequest | null = null;

export function sendToChat(request: ChatRequest): void {
  waiting = request;
}

/** Gives the request once, so that coming back to the chat later does not ask again. */
export function takeChatRequest(): ChatRequest | null {
  const request = waiting;
  waiting = null;
  return request;
}
