import { visitorCode } from "@/lib/api/visitor";
import { NOT_FOUND_PAGE, PAGES, withoutTwin } from "@/lib/pages";

import { record } from "./log";

const DIGEST = /^\d{1,20}$/;

/** `routePath` is the file's route, such as "/about" or "/about/page". Any other text is not written. */
export function recordServerError(
  error: unknown,
  routePath: string,
  forwardedFor?: string | string[],
) {
  // A call to the API has its line from calls.ts, also when its answer is cut, which Next.js tells us here too. A
  // fault in the route that takes the reports must not make another one.
  if (routePath.startsWith("/api/")) return;
  const digest = error instanceof Error && "digest" in error ? error.digest : undefined;
  const route = withoutTwin(routePath.replace(/\/page$/, "") || "/");
  record(
    {
      kind: "server-error",
      place: PAGES.includes(route) ? route : NOT_FOUND_PAGE,
      status: 500,
      ms: null,
      reference: typeof digest === "string" && DIGEST.test(digest) ? digest : null,
    },
    "server",
    visitorCode(new Headers(forwardedFor ? { "x-forwarded-for": String(forwardedFor) } : {})),
  );
}
