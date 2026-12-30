import { referenceOf } from "@/lib/api/reference";
import type { CallEnd } from "@/lib/api/proxy";

import { record } from "./log";

/** Longer than this and a person thinks that it is broken. Our own choice. */
const SLOW_MS = 10_000;
/** The assistant writes its answer while the person reads. */
const SLOW_ANSWER_MS = 30_000;

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * For one call to the API, made when it starts. What it returns takes how the call ended, and writes a line when it
 * failed or was slow. The proxy sees every call itself, so the browser has nothing to report about them.
 */
export function watchCall(place: string, visitor: string | undefined) {
  const start = performance.now();
  const slow = place.startsWith("/api/v1/assistant/") ? SLOW_ANSWER_MS : SLOW_MS;
  return ({ status, how, problem }: CallEnd) => {
    const ms = Math.round(performance.now() - start);
    const hasFailed = how === "cut" || (how === "answered" && status !== null && status >= 500);
    if (!hasFailed && ms < slow) return;
    record(
      {
        kind: hasFailed ? "api-failed" : "api-slow",
        place,
        status,
        ms,
        reference: (problem && referenceOf(parse(problem))) || null,
      },
      "server",
      visitor,
    );
  };
}
