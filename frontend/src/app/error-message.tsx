"use client";

import { type MouseEvent, useEffect, useRef, useState } from "react";

import { BonnetUpPicture } from "@/components/BeamPictures";
import { report } from "@/lib/errors/report";
import { MAIN_ACTION_CLASS, OTHER_ACTION_CLASS, Recovery } from "@/components/Recovery";

// Next.js keeps earlier pages in the document, hidden.
const findVisible = (selector: string) =>
  [...document.querySelectorAll<HTMLElement>(selector)].find(
    (each) => !each.closest('[style*="display: none"]'),
  );

// The form of the server's own reference. Anything else could hold a number plate or part of a message.
const REFERENCE = /^\d{1,20}$/;

/** The name of the browser tab while one of our error pages shows. */
export const ERROR_TITLE = "We could not show this page | Kerbscope";

function serverReference(error: unknown): string | undefined {
  if (!(error instanceof Error) || !("digest" in error)) return;
  const { digest } = error;
  return typeof digest === "string" && REFERENCE.test(digest) ? digest : undefined;
}

/** One line in our own log (#266). An error with the server's reference has its line already. */
export function useReport(error: unknown) {
  useEffect(() => {
    if (!serverReference(error)) report("page-error");
  }, [error]);
}

const LONGEST_CHECK_MS = 5_000;

/** Asks only for the check that our own web server answers itself. It sends nothing about the person or the error. */
async function canReachUs(check: AbortController): Promise<boolean> {
  // Not AbortSignal.timeout: an older browser without it would never get past this check.
  const timer = setTimeout(() => check.abort(), LONGEST_CHECK_MS);
  try {
    const { ok } = await fetch("/health/live", { cache: "no-store", signal: check.signal });
    return ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

const LONGEST_WAIT_MS = 15_000;

/**
 * The button goes away when the page works again, and the browser then forgets where the person was.
 * A keyboard or a screen reader goes on from the new page's heading. A page that is still loading has
 * no heading yet, so its main part gets the focus until the heading arrives. This stops as soon as the
 * person, or the page itself, moves the focus.
 */
function focusNewPage() {
  let placed: Element | null = null;
  const observer = new MutationObserver(place);
  const timer = setTimeout(stop, LONGEST_WAIT_MS);

  function stop() {
    observer.disconnect();
    clearTimeout(timer);
  }
  function place() {
    const active = document.activeElement ?? document.body;
    if (active !== document.body && active !== placed) return stop();
    const heading = findVisible("main h1");
    const target = heading ?? findVisible("main");
    if (target && target !== active) {
      target.tabIndex = -1;
      // Only the first move scrolls: by the second one, the person may be reading further down.
      target.focus({ preventScroll: placed !== null });
      placed = target;
    }
    if (heading) stop();
  }

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["style"],
  });
  place();
}

/**
 * What error.tsx and global-error.tsx show. Never the error's message: from a Server Component it
 * is a generic one anyway, and from a Client Component it may hold anything. The digest is the id
 * the server logged the real error under, so a user can quote it. The page has all it needs in its
 * own code, because the network can be what failed.
 */
export function ErrorMessage({ error, retry }: { error: unknown; retry: () => void }) {
  const reference = serverReference(error);
  const isRetried = useRef(false);
  /** The check that runs now. A press during it does nothing. */
  const checkRef = useRef<AbortController | null>(null);
  const [working, setWorking] = useState<"retry" | "home" | null>(null);
  const [failures, setFailures] = useState(0);

  useEffect(() => {
    return () => {
      // Next.js can hide this page and show it again, so its buttons must work again then.
      checkRef.current?.abort();
      checkRef.current = null;
      setWorking(null);
      // One frame later, the new page is there and has put the focus where it wants it.
      if (isRetried.current) requestAnimationFrame(focusNewPage);
    };
  }, []);

  /** With no network, both buttons would end on the browser's own error page. So this one stays until we answer. */
  async function whenReachable(action: "retry" | "home", go: () => void) {
    if (checkRef.current) return;
    const check = new AbortController();
    checkRef.current = check;
    setWorking(action);
    const isReached = await canReachUs(check);
    // The person has left this page.
    if (checkRef.current !== check) return;
    // Also after success: the browser's Back button can bring this page back as it was.
    checkRef.current = null;
    setWorking(null);
    if (isReached) go();
    else setFailures((count) => count + 1);
  }

  function goHome(event: MouseEvent) {
    // A press that opens a new tab leaves this page as it is.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void whenReachable("home", () => {
      // The whole page loads again, which also clears what went wrong. The router would keep the error.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/");
    });
  }

  return (
    <main className="mx-auto flex w-full max-w-[1320px] flex-1 flex-col justify-center px-4 sm:px-8">
      <Recovery
        title="We could not show this page"
        picture={<BonnetUpPicture />}
        isAlert
        status={
          // A new key each time, so a screen reader also says it after the second try.
          failures > 0 ? (
            <p key={failures} className="mt-5">
              We still cannot reach Kerbscope. Check your internet connection, or try again in a few
              minutes.
            </p>
          ) : null
        }
        actions={
          <>
            {/* aria-disabled and not disabled, which would take the focus away. */}
            <button
              type="button"
              aria-disabled={working !== null}
              onClick={() =>
                void whenReachable("retry", () => {
                  isRetried.current = true;
                  retry();
                })
              }
              className={`${MAIN_ACTION_CLASS} min-w-[min(7.75rem,100%)] justify-center aria-disabled:cursor-progress`}
            >
              {working === "retry" ? "Trying" : "Try again"}
            </button>
            {/* A plain link, so it works when our code does not. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              onClick={goHome}
              className={`${OTHER_ACTION_CLASS} min-w-[min(13.25rem,100%)] justify-center`}
            >
              {working === "home" ? "Opening" : "Go to the home page"}
            </a>
          </>
        }
      >
        <p>Try again. If it still does not work, go to the home page.</p>
        {reference ? (
          <p className="bg-bg-tertiary rounded-md px-3 py-1 text-sm">
            Reference: <code className="font-mono">{reference}</code>
          </p>
        ) : null}
      </Recovery>
    </main>
  );
}
