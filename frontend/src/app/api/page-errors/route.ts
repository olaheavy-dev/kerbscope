// Takes a browser's report that a page broke (src/lib/errors/report.ts), and writes one line to our own log (#266).
// Next.js picks this route before /api/[...path], so nothing here reaches the API.
import { visitorCode } from "@/lib/api/visitor";
import { record } from "@/lib/errors/log";
import { BROWSER_KINDS, type BrowserKind } from "@/lib/errors/report";
import { NOT_FOUND_PAGE, PAGES } from "@/lib/pages";

/** The longest real report has 54. */
const MOST_BYTES = 256;

/** No words: nobody reads them, and the browser's console would show them. */
const answer = (status: number) =>
  new Response(null, { status, headers: { "cache-control": "no-store" } });

/** The body, or nothing as soon as it is too large. It need not say its length. */
async function readSmall(request: Request): Promise<string | undefined> {
  if (Number(request.headers.get("content-length")) > MOST_BYTES) return;
  const reader = request.body?.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for (let part = await reader?.read(); part?.value; part = await reader?.read()) {
    size += part.value.byteLength;
    if (size > MOST_BYTES) {
      // Not awaited: a caller could keep it waiting.
      void reader?.cancel().catch(() => {});
      return;
    }
    text += decoder.decode(part.value, { stream: true });
  }
  return text;
}

function read(text: string): { kind: BrowserKind; page: string } | undefined {
  try {
    const { kind, page } = JSON.parse(text);
    if (BROWSER_KINDS.includes(kind) && [...PAGES, NOT_FOUND_PAGE].includes(page))
      return { kind, page };
  } catch {
    // No JSON, or no object.
  }
}

export async function POST(request: Request) {
  // A browser says itself where a call comes from, and a page cannot change that. An older one says nothing.
  // https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Sec-Fetch-Site
  if ((request.headers.get("sec-fetch-site") ?? "same-origin") !== "same-origin")
    return answer(403);
  // Another website cannot send JSON here without asking first, and we never say yes.
  if (request.headers.get("content-type") !== "application/json") return answer(415);
  // A person who leaves while it arrives is no error.
  const text = await readSmall(request).catch(() => "");
  if (text === undefined) return answer(413);
  const report = read(text);
  if (!report) return answer(400);
  const { kind, page } = report;
  record(
    { kind, place: page, status: null, ms: null, reference: null },
    "browser",
    visitorCode(request.headers),
  );
  // The same answer over a limit, so a caller learns nothing about the limits.
  return answer(204);
}
