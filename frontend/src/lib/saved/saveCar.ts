import "server-only";

import { type CallWatch, problem } from "@/lib/api/proxy";
import { readSmall } from "@/lib/api/readSmall";
import { auditRecord } from "@/lib/vehicles/apiRecords";

import { shortAnswerOf } from "./shortAnswer";

/** A number plate, and room for what we do not read. */
const MOST_BYTES = 1_024;
/** The API waits for DVLA and DVSA itself, and gives up before this. */
const PATIENCE_MS = 30_000;

type Options = {
  baseUrl: string | undefined;
  credentials: Record<string, string>;
  watch: CallWatch;
};

const COULD_NOT = { error: "Could not save just now. Try again." };
const answer = (status: number, body: unknown) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });

/**
 * The call that saves a car, with our own short answer in it. The browser names the car, and nothing else that it
 * sends is used: our server asks the API for its check and works the answer out from that. The API keeps the check, so
 * the save after it asks DVLA and DVSA nothing new.
 *
 * It gives a Response when the car cannot be saved. It never saves a car without an answer, because that would take
 * away the answer of an earlier save.
 */
export async function withOurAnswer(
  request: Request,
  { baseUrl, credentials, watch }: Options,
): Promise<Request | Response> {
  const end = (response: Response) => {
    watch.onEnd(response.status, "answered");
    return response;
  };
  const registrationNumber = plateIn(await readSmall(request, MOST_BYTES).catch(() => undefined));
  if (!registrationNumber) return end(problem(400, "Bad Request", "Send a number plate."));
  if (!baseUrl) return end(answer(503, COULD_NOT));

  const headers = { "content-type": "application/json", accept: "application/json" };
  // Not who is signed in: checking a car never says that (src/lib/auth.ts).
  const asked = new Headers({ ...headers, ...credentials });
  asked.delete("authorization");
  // This check is part of the save, so the API counts it only when it has to look the car up (VisitorLimits.cs).
  asked.set("x-kerbscope-for-save", "1");
  watch.onSent();
  try {
    const checked = await fetch(
      new URL("v1/vehicles/audit", baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`),
      {
        method: "POST",
        headers: asked,
        body: JSON.stringify({ registrationNumber }),
        redirect: "manual",
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(PATIENCE_MS)]),
      },
    );
    // A wrong plate or a limit: the API's own words are right here too.
    if (checked.status >= 400 && checked.status < 500)
      return end(answer(checked.status, await checked.json().catch(() => COULD_NOT)));
    if (!checked.ok) {
      await checked.body?.cancel();
      return end(answer(503, COULD_NOT));
    }
    const shortAnswer = shortAnswerOf(auditRecord(await checked.json()));
    return new Request(request.url, {
      method: "POST",
      headers,
      body: JSON.stringify({ registrationNumber, shortAnswer }),
      signal: request.signal,
    });
  } catch (error) {
    if (request.signal.aborted) watch.onEnd(null, "left");
    else watch.onNoAnswer(error);
    return end(answer(503, COULD_NOT));
  }
}

function plateIn(text: string | undefined): string | undefined {
  try {
    const { registrationNumber } = JSON.parse(text ?? "") as { registrationNumber?: unknown };
    return typeof registrationNumber === "string" && registrationNumber.trim()
      ? registrationNumber
      : undefined;
  } catch {
    return undefined;
  }
}
