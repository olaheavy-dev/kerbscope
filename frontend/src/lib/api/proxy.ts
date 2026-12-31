/**
 * The same-origin API proxy behind `/api/*` (src/app/api/[...path]/route.ts).
 *
 * The browser calls `/api/v1/...` on the frontend's own origin, so the backend needs no CORS and
 * its credentials never reach the browser: this forwards the request to `API_BASE_URL`, read on
 * every request (Next.js rewrites are fixed at build time, so one image can't move between
 * environments with them). Only a short list of request headers goes through; the browser's
 * cookies and Authorization never do, and the signed-in user's credentials are attached here,
 * server-side, by `backendCredentials` (src/lib/auth.ts). Bodies stream both ways.
 */

// Request headers the backend may see. Everything else, cookies and Authorization above all, stays
// with the frontend.
const FORWARDED_REQUEST_HEADERS = [
  "accept",
  "accept-language",
  "content-type",
  "if-match",
  "if-none-match",
  "x-request-id",
];

// Hop-by-hop headers (RFC 9110 section 7.6.1), the encoding and length fetch has already undone,
// and cookies: the backend's cookies must not land on the frontend's origin.
const DROPPED_RESPONSE_HEADERS = [
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-connection",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "content-encoding",
  "content-length",
  "set-cookie",
];

// An assistant run may take 120 s (AgentHarnessOptions in the backend). This waits a little longer,
// so the backend's own answer arrives first.
export const TIMEOUT_MS = 130_000;

/**
 * The largest body that an endpoint of the backend takes (BodyLimits.cs there). The backend refuses one too, but
 * it can close the connection while this still sends, and then its 413 is lost.
 */
export const MOST_BODY_BYTES = 64 * 1024;

/** Hears how a call goes, for our log (src/lib/errors/calls.ts). Not a call that was refused here. It must not throw. */
export type CallWatch = {
  /** The browser has sent its whole body, so from now on the API is what takes time. */
  onSent: () => void;
  onHeaders: (headers: Headers) => void;
  onPart: (part: Uint8Array) => void;
  /** Why there was no answer. It prints it, with a limit, because an outage gives one for every call. */
  onNoAnswer: (error: unknown) => void;
  /**
   * The status is what the browser got, or null when the person left before there was an answer.
   * "cut": the answer stopped halfway. "left": the person did not wait for the end.
   */
  onEnd: (status: number | null, how: "answered" | "cut" | "left") => void;
};

/** So much of a body is taken before the API reads it, so that a usual one has arrived when `onSent` is called. */
const BODY_AHEAD_BYTES = 4_096;

export type ProxyOptions = {
  /** Where the backend is, e.g. http://api:8000; unset answers 503. */
  baseUrl: string | undefined;
  /** Headers that say who is calling, from backendCredentials. */
  credentials: Record<string, string>;
  fetch?: typeof fetch;
  timeoutMs?: number;
  watch?: CallWatch;
};

/** An RFC 9457 problem, the shape the backend's own errors have. */
export function problem(status: number, title: string, detail: string): Response {
  return Response.json(
    { type: "about:blank", title, status, detail },
    {
      status,
      headers: { "content-type": "application/problem+json", "cache-control": "no-store" },
    },
  );
}

/** A path segment that could climb out of the API's base path, or address no resource. */
function unsafe(segment: string): boolean {
  return segment === "" || segment === "." || segment === ".." || /[/\\]/.test(segment);
}

/** No words, like the backend's own 413: a page shows a problem's title, and it has better words. */
function tooLarge(): Response {
  return new Response(null, { status: 413, headers: { "cache-control": "no-store" } });
}

export async function forward(
  request: Request,
  path: string[],
  options: ProxyOptions,
): Promise<Response> {
  const { baseUrl, credentials, fetch: send = fetch, timeoutMs = TIMEOUT_MS, watch } = options;
  if (!baseUrl) {
    watch?.onEnd(503, "answered");
    return problem(503, "Service Unavailable", "The API is not configured: set API_BASE_URL.");
  }
  if (path.length === 0 || path.some(unsafe)) {
    return problem(404, "Not Found", "No such API path.");
  }

  if (Number(request.headers.get("content-length")) > MOST_BODY_BYTES) {
    // Read and thrown away, because a browser waits for the answer until it has sent everything.
    request.body?.pipeTo(new WritableStream()).catch(() => {});
    return tooLarge();
  }

  const base = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  // Without the request's query: no page call has one, and a caller's can hold anything, a number plate too.
  const target = new URL(path.map(encodeURIComponent).join("/"), base);

  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }
  for (const [name, value] of Object.entries(credentials)) headers.set(name, value);

  // Not AbortSignal.timeout: that keeps the call in memory until its time is over, also when the answer came
  // long before.
  const limit = new AbortController();
  const timer = setTimeout(
    () => limit.abort(new DOMException("The API took too long.", "TimeoutError")),
    timeoutMs,
  );
  const stopTimer = () => clearTimeout(timer);

  // A body need not give its length, so it is counted too.
  let sent = 0;
  const counted = new TransformStream<Uint8Array, Uint8Array>(
    {
      transform(chunk, controller) {
        sent += chunk.byteLength;
        if (sent > MOST_BODY_BYTES) controller.error(new RangeError("The body is too large."));
        else controller.enqueue(chunk);
      },
      flush: () => watch?.onSent(),
    },
    undefined,
    new ByteLengthQueuingStrategy({ highWaterMark: BODY_AHEAD_BYTES }),
  );

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const init: RequestInit & { duplex?: "half" } = {
    method: request.method,
    headers,
    body: hasBody ? request.body?.pipeThrough(counted) : undefined,
    // A streamed request body needs half-duplex (the Fetch standard; Node's fetch insists).
    duplex: hasBody ? "half" : undefined,
    // A redirect goes back to the browser as it is, never followed with the user's credentials.
    redirect: "manual",
    signal: AbortSignal.any([request.signal, limit.signal]),
  };

  if (!init.body) watch?.onSent();

  let upstream: Response;
  try {
    upstream = await send(target, init);
  } catch (error) {
    stopTimer();
    if (sent > MOST_BODY_BYTES) return tooLarge();
    // The answer below hides the reason. A person who left is no fault. console-lines.ts decides what is printed.
    if (!request.signal.aborted) (watch?.onNoAnswer ?? console.error)(error);
    const isTooSlow = error instanceof DOMException && error.name === "TimeoutError";
    if (request.signal.aborted) watch?.onEnd(null, "left");
    else watch?.onEnd(isTooSlow ? 504 : 502, "answered");
    if (isTooSlow) {
      return problem(504, "Gateway Timeout", "The API took too long to answer.");
    }
    return problem(502, "Bad Gateway", "The API could not be reached.");
  }

  const responseHeaders = new Headers(upstream.headers);
  for (const name of DROPPED_RESPONSE_HEADERS) responseHeaders.delete(name);
  const { status, statusText } = upstream;
  watch?.onHeaders(upstream.headers);
  const reader = upstream.body?.getReader();
  if (!reader) {
    stopTimer();
    watch?.onEnd(status, "answered");
    return new Response(null, { status, statusText, headers: responseHeaders });
  }

  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (!done) {
          watch?.onPart(value);
          controller.enqueue(value);
          return;
        }
        stopTimer();
        watch?.onEnd(status, "answered");
        controller.close();
      } catch (error) {
        // Broken off, too slow, or the person left. After "cancel" below, this changes nothing.
        stopTimer();
        watch?.onEnd(status, request.signal.aborted ? "left" : "cut");
        controller.error(error);
      }
    },
    // The browser's connection closed, or the reader stopped on purpose.
    cancel(reason) {
      stopTimer();
      watch?.onEnd(status, "left");
      return reader.cancel(reason);
    },
  });
  return new Response(body, { status, statusText, headers: responseHeaders });
}
