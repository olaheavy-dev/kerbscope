import { visitorCode } from "@/lib/api/visitor";
import { NOT_FOUND_PAGE, PAGES } from "@/lib/pages";

import { PROXY_ROUTE } from "./entry";
import { record } from "./log";

const DIGEST = /^\d{1,20}$/;

/** `routePath` is the file's route, such as "/pricing" or "/api/[...path]/route". Any other text is not written. */
export function recordServerError(
  error: unknown,
  routePath: string,
  forwardedFor?: string | string[],
) {
  const digest = error instanceof Error && "digest" in error ? error.digest : undefined;
  const route = routePath.replace(/\/(?:page|route)$/, "") || "/";
  record(
    {
      kind: "server-error",
      place: [...PAGES, PROXY_ROUTE].includes(route) ? route : NOT_FOUND_PAGE,
      status: 500,
      ms: null,
      reference: typeof digest === "string" && DIGEST.test(digest) ? digest : null,
    },
    "server",
    visitorCode(new Headers(forwardedFor ? { "x-forwarded-for": String(forwardedFor) } : {})),
  );
}
