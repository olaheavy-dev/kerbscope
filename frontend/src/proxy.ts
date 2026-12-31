// Runs before every page request: sets the Content Security Policy (src/lib/csp.ts). The other
// security headers are static and come from next.config.ts.
import { NextResponse, type NextRequest } from "next/server";

import { connectOrigins, contentSecurityPolicy, usesNonce } from "@/lib/csp";
import { isTwin, twinOf, withoutTwin } from "@/lib/pages";
import { FINISH_PATH, SIGN_IN_PAGE } from "@/lib/signIn/paths";
import { isSignInOn, signInSettings } from "@/lib/signIn/settings";

const CSP = "content-security-policy";

/**
 * The nonce that this function gave the request before, when a server sent the rewrite to itself. The browser gets the
 * policy of that first pass, so the scripts need the same nonce. No website can make a browser send this header with a
 * page request.
 */
const nonceOf = (request: NextRequest) =>
  request.headers.get(CSP)?.match(/'nonce-([A-Za-z0-9+/]{48})'/)?.[1];

export function proxy(request: NextRequest) {
  // This app has no server action (https://nextjs.org/docs/app/guides/server-actions). Next.js still reads the
  // header that names one, and prints its value when there is no such action, a number plate too (#268).
  // An app that gets its first server action has to take this away.
  if (request.headers.has("next-action")) return new NextResponse(null, { status: 404 });
  const options = {
    dev: process.env.NODE_ENV === "development",
    // Read per request, like API_BASE_URL, so one build serves every environment.
    connectSrc: connectOrigins(process.env.CSP_CONNECT_SRC),
  };
  const { pathname } = request.nextUrl;
  const isOn = isSignInOn();
  // Without its setting the sign-in page is an address like any other wrong one: the same page, status and policy.
  // The twins too. With the setting they stay reachable: a server that listens on 127.0.0.1 sends a rewrite to
  // itself as a new request, which comes through here again.
  const isMissing = !isOn && (isTwin(pathname) || [SIGN_IN_PAGE, FINISH_PATH].includes(pathname));
  /** The page with the account in its header, for its own address and for the one that it stands in for. */
  const twin = isOn ? (isTwin(pathname) ? pathname : twinOf(pathname)) : undefined;
  if (!twin && !(isOn && usesNonce(pathname))) {
    const response = isMissing
      ? NextResponse.rewrite(new URL("/_no-such-page", request.url))
      : NextResponse.next();
    response.headers.set(CSP, contentSecurityPolicy(options));
    return response;
  }

  // These pages can show a person's email address, so only the scripts of this very response may run.
  const nonce = (isTwin(pathname) && nonceOf(request)) || btoa(crypto.randomUUID());
  const policy = contentSecurityPolicy({ ...options, nonce });
  // Next.js reads the nonce from the request's policy and puts it on every script it renders.
  const headers = new Headers(request.headers);
  headers.set(CSP, policy);
  const response =
    twin && twin !== pathname
      ? NextResponse.rewrite(new URL(twin, request.url), { request: { headers } })
      : NextResponse.next({ request: { headers } });
  response.headers.set(CSP, policy);
  if (twin) {
    // A twin also answers at its own address. This names the page's real one, so a search engine lists it once.
    const real = new URL(withoutTwin(twin), signInSettings().siteOrigin);
    response.headers.set("link", `<${real.href}>; rel="canonical"`);
    // Next.js marks a page that is made for each request "no-store". A browser may then not bring it back with Back,
    // and a chat would be lost. Only a person with our cookies needs that mark.
    if (request.cookies.size === 0) response.headers.set("cache-control", "private, no-cache");
  }
  return response;
}

export const config = {
  matcher: [
    // Every address, the API's too, when the request names a server action.
    { source: "/:path*", has: [{ type: "header", key: "next-action" }] },
    {
      // Pages only: not the API proxy or build assets. Prefetches too: Next.js fetches a page before a press on its
      // link, and while sign-in is on that must be the same page that the press then shows.
      source: "/((?!api(?:/|$)|_next/static|_next/image|favicon.ico).*)",
    },
  ],
};
