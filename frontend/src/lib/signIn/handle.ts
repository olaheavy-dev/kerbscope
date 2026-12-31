import "server-only";

import { problem } from "@/lib/api/proxy";
import { readSmall } from "@/lib/api/readSmall";
import { visitorCode } from "@/lib/api/visitor";
import { record } from "@/lib/errors/log";

import { TooManyTries } from "./neonCalls";
import type { AskState } from "./paths";
import { isFromOurPage } from "./sameSite";
import { isSignInOn, signInSettings } from "./settings";

/** An address has at most 254 characters, and one of our paths about 60. */
const MOST_BYTES = 1_024;

const STATUS: Record<AskState, number> = {
  sent: 200,
  "wrong-email": 400,
  "limit-hour": 429,
  "limit-day": 429,
  "limit-month": 429,
  "limit-tries": 429,
  unavailable: 503,
};

export const answer = (state: AskState) =>
  Response.json({ state }, { status: STATUS[state], headers: { "cache-control": "no-store" } });

/** The 404 of an address that is not there, the 403 for another website, or nothing. */
export function refusedCall(request: Request): Response | undefined {
  if (!isSignInOn()) return problem(404, "Not Found", "No such API path.");
  if (!isFromOurPage(request, signInSettings().siteOrigin))
    return problem(403, "Forbidden", "This call did not come from a page of this website.");
}

/** What our page sent, or an empty object. A person who leaves while it arrives is no error. */
export async function readCall(request: Request): Promise<Record<string, unknown>> {
  if (request.headers.get("content-type") !== "application/json") return {};
  try {
    const body: unknown = JSON.parse((await readSmall(request, MOST_BYTES)) ?? "");
    return typeof body === "object" && body !== null ? { ...body } : {};
  } catch {
    return {};
  }
}

/** What to say when a call to Neon did not work. A limit is no fault, so it has no line in the log. */
export function answerFailure(error: unknown, place: string, headers: Headers) {
  if (error instanceof TooManyTries) return answer("limit-tries");
  recordUnavailable(place, headers);
  return answer("unavailable");
}

/** One line in our own log when Neon could not be used. It never says for whom. */
export function recordUnavailable(place: string, headers: Headers) {
  record(
    { kind: "api-failed", place, status: 503, ms: null, reference: null },
    "server",
    visitorCode(headers),
  );
}
