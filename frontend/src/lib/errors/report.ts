// What the browser tells our own web server when a page breaks (#266): the kind of error and the page. Never
// the error's words, its place in the code or the address, because each can hold a number plate.
import { NOT_FOUND_PAGE, PAGES } from "@/lib/pages";

export const BROWSER_KINDS = ["page-error", "unhandled-rejection"] as const;
export type BrowserKind = (typeof BROWSER_KINDS)[number];

/** Only in this page's memory, so a page that is loaded again starts afresh. */
const reported = new Set<string>();

/** Never throws, never waits and never tries again. */
export function report(kind: BrowserKind) {
  try {
    const { pathname } = window.location;
    const page = PAGES.includes(pathname) ? pathname : NOT_FOUND_PAGE;
    const body = JSON.stringify({ kind, page });
    if (reported.has(body)) return;
    reported.add(body);
    // Not sendBeacon: that always sends cookies. With keepalive, the call also goes on when the person leaves.
    // https://developer.mozilla.org/en-US/docs/Web/API/RequestInit#keepalive
    fetch("/api/page-errors", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
      credentials: "omit",
      priority: "low",
    }).catch(() => {});
  } catch {
    // The page matters more than the report.
  }
}
