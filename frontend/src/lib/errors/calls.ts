import type { CallWatch } from "@/lib/api/proxy";

import { record, recordReason } from "./log";

/** Longer than this and a person thinks that it is broken. Our own choice. */
const SLOW_MS = 10_000;
/** The assistant writes its answer while the person reads. */
const SLOW_ANSWER_MS = 30_000;

/** An unexpected error from the API has about 200 bytes, and the last event of a broken answer about 70. */
const MOST_PROBLEM = 4_096;
const MOST_EVENT = 200;

const TRACE_ID = /"traceId":"([0-9a-f]{32})"/;
// The API writes an event's name at the start of a line. Its data is JSON, which holds no line break of its own, so
// nothing that a person typed can look like one (WriteSseAsync in the backend's Program.cs).
const RESULT_EVENT = /\nevent: final-result\n/;
const ERROR_EVENT = /\nevent: error\ndata: ([^\n]*)\n/;

/** Reads an answer as it goes by, and keeps only what a line in our log needs. */
function readAnswer() {
  const decoder = new TextDecoder();
  let isStream = false;
  let hasResult = false;
  let reference: string | null = null;
  let kept = "\n";
  return {
    start(headers: Headers) {
      isStream = headers.get("content-type")?.startsWith("text/event-stream") ?? false;
    },
    add(part: Uint8Array) {
      if (!isStream) {
        if (kept.length < MOST_PROBLEM)
          kept += decoder.decode(part.subarray(0, MOST_PROBLEM), { stream: true });
        return;
      }
      if (hasResult) return;
      const text = kept + decoder.decode(part, { stream: true });
      hasResult = RESULT_EVENT.test(text);
      reference ??= TRACE_ID.exec(ERROR_EVENT.exec(text)?.[1] ?? "")?.[1] ?? null;
      // An event can arrive in two parts.
      kept = text.slice(-MOST_EVENT);
    },
    /** A stream that ends in good order without its result has failed too: the page has nothing to show. */
    lacksResult: () => isStream && !hasResult,
    // Not JSON.parse, because an error that is cut can still have its reference.
    reference: () => (isStream ? reference : (TRACE_ID.exec(kept)?.[1] ?? null)),
  };
}

/**
 * For one call to the API. It writes at most one line, when the call failed or was slow. The proxy sees every call
 * itself, so the browser has nothing to report about them.
 */
export function watchCall(place: string, visitor: string | undefined): CallWatch {
  const slow = place.startsWith("/api/v1/assistant/") ? SLOW_ANSWER_MS : SLOW_MS;
  const answer = readAnswer();
  /** Unknown until the whole body has arrived: a slow sender says nothing about the API. */
  let start: number | undefined;
  let hasEnded = false;
  return {
    onSent() {
      start = performance.now();
    },
    onHeaders: answer.start,
    onPart: answer.add,
    onNoAnswer: (error) => recordReason(error, visitor),
    onEnd(status, how) {
      if (hasEnded) return;
      hasEnded = true;
      const ms = start === undefined ? null : Math.round(performance.now() - start);
      // The time ran out while the browser was still sending.
      if (status === 504 && ms === null) return;
      const isError = status !== null && status >= 500;
      const hasFailed = how === "cut" || (how === "answered" && (isError || answer.lacksResult()));
      if (!hasFailed && (ms ?? 0) < slow) return;
      const kind = hasFailed ? "api-failed" : "api-slow";
      const reference = hasFailed ? answer.reference() : null;
      record({ kind, place, status, ms, reference }, "server", visitor);
    },
  };
}
