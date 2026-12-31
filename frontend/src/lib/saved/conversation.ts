import type { Outcome, SealedAnswer } from "./calls";
import { SAVE } from "./words";

/** The most that one call takes (SaveConversationRequest.MostAnswers and BodyLimits.Conversation in the API). */
const MOST_ANSWERS = 10;
const MOST_BYTES = 60_000;

const sizeOf = (answer: SealedAnswer) =>
  new TextEncoder().encode(JSON.stringify(answer)).byteLength + 1;

/** The answers in as few calls as the API's limits allow, in their own order. */
export function inCalls(answers: readonly SealedAnswer[]): SealedAnswer[][] {
  const calls: SealedAnswer[][] = [];
  let room = 0;
  for (const answer of answers) {
    const size = sizeOf(answer);
    const last = calls.at(-1);
    if (last && last.length < MOST_ANSWERS && size <= room) {
      last.push(answer);
      room -= size;
    } else {
      calls.push([answer]);
      room = MOST_BYTES - size;
    }
  }
  return calls;
}

/** Sends them all, and says after each call which ones are saved. It stops at the first call that is refused. */
export async function saveInCalls(
  conversationId: string,
  answers: readonly SealedAnswer[],
  save: (id: string, answers: SealedAnswer[]) => Promise<Outcome<null>>,
  onSaved: (runIds: string[]) => void,
): Promise<Outcome<null>> {
  for (const call of inCalls(answers)) {
    const outcome = await save(conversationId, call);
    if (outcome.kind !== "done") return outcome;
    onSaved(call.map(({ runId }) => runId));
  }
  return { kind: "done", data: null };
}

/** An answer that this page made itself. The API never saw it, so it has no seal and cannot be saved. */
export type PageMade =
  "fault" | "recalls" | "similar" | "report-card" | "quote" | "rights" | "finance" | "compared";

const NAMES: Record<PageMade, string> = {
  fault: "what an MOT item means",
  recalls: "safety recalls",
  similar: "similar cars",
  "report-card": "the report card",
  quote: "the garage quote",
  rights: "your rights",
  finance: "the finance check",
  compared: "the comparison",
};

const AND = new Intl.ListFormat("en-GB", { type: "conjunction" });

/** Names what a save leaves out, or null when it leaves nothing out. */
export function notIncluded(made: readonly PageMade[]): string | null {
  const names = [...new Set(made)].map((kind) => NAMES[kind]);
  return names.length > 0 ? SAVE.notIncluded(AND.format(names)) : null;
}
