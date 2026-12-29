// The only calls that the web server passes on to the API (#272): the ones that the pages make. A new
// call from a page needs its line here. Everything else gets the same 404.
import { problem } from "@/lib/api/proxy";

const METHODS = new Map([
  ["/api/v1/vehicles/sample-cars", "GET"],
  ["/api/v1/vehicles/audit", "POST"],
  ["/api/v1/assistant/run", "POST"],
  ["/api/v1/assistant/stream", "POST"],
  ["/api/v1/assistant/ratings", "POST"],
  ["/api/v1/verifiers/quote-check", "POST"],
  ["/api/v1/verifiers/cra-window", "POST"],
  ["/api/v1/finance/check", "POST"],
]);

/** The paths above, which the traces keep as they are (src/lib/telemetry.ts). */
export const ALLOWED_PATHS = [...METHODS.keys()];

/** The 404 for a call that must not reach the API, or nothing for one that may. */
export function refusal(request: Request): Response | undefined {
  // Next.js answers HEAD with the handler for GET, so HEAD goes where GET goes.
  const method = request.method === "HEAD" ? "GET" : request.method;
  // The address as it is written, so another case or an encoded letter is another path.
  if (METHODS.get(new URL(request.url).pathname) !== method) {
    return problem(404, "Not Found", "No such API path.");
  }
}
