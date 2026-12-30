// Runs in the browser before React does, so it also hears an error while a page starts:
// https://nextjs.org/docs/app/api-reference/file-conventions/instrumentation-client
// An error that an error page of ours catches does not come here. That page reports it.
import { report } from "@/lib/errors/report";

/** An error from the server has its number, and its line in our log already. */
const isFromServer = (error: unknown) =>
  error instanceof Error && "digest" in error && typeof error.digest === "string";

window.addEventListener("error", ({ error, filename }) => {
  // No error: a script of another origin, or the browser's own notice about ResizeObserver.
  if (!error || isFromServer(error)) return;
  // A browser extension runs in the page too, and we cannot mend it.
  if (filename && !filename.startsWith(`${window.location.origin}/`)) return;
  report("page-error");
});

window.addEventListener("unhandledrejection", ({ reason }) => {
  // A call that was stopped on purpose, for example because the person left.
  if (reason instanceof DOMException && reason.name === "AbortError") return;
  if (isFromServer(reason)) return;
  report("unhandled-rejection");
});
