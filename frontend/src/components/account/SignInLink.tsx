"use client";

import { usePathname } from "next/navigation";

import { withoutTwin } from "@/lib/pages";
import { leaveToSignIn } from "@/lib/saved/comeBack";
import { returnPath, SIGN_IN_PAGE } from "@/lib/signIn/paths";

/** To the sign-in page, which comes back to this page afterwards. */
export function SignInLink() {
  // On the server it is the address after src/proxy.ts, and in the browser the one that the person sees.
  const pathname = withoutTwin(usePathname());
  const to = returnPath(pathname);
  return (
    // The browser loads this page itself, and not Next.js: the page has a stricter policy for scripts, and a browser
    // only takes a policy with a new load (src/lib/csp.ts).
    <a
      href={to === "/" ? SIGN_IN_PAGE : `${SIGN_IN_PAGE}?to=${encodeURIComponent(to)}`}
      // A chat that is open on this page is there again afterwards (#586).
      onClick={(event) => leaveToSignIn(event)}
      aria-current={pathname === SIGN_IN_PAGE ? "page" : undefined}
      className="border-border-secondary bg-bg-secondary text-text-primary hover:bg-surface-hover inline-flex min-h-11 items-center rounded-full border px-4 text-sm font-semibold whitespace-nowrap transition-colors"
    >
      Sign in
    </a>
  );
}
