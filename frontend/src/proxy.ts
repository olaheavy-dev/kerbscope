// Runs before every page request: sets the Content Security Policy (src/lib/csp.ts). The other
// security headers are static and come from next.config.ts.
import { NextResponse, type NextRequest } from "next/server";

import { connectOrigins, contentSecurityPolicy, usesNonce } from "@/lib/csp";
import { FINISH_PATH, SIGN_IN_PAGE } from "@/lib/signIn/paths";
import { isSignInOn } from "@/lib/signIn/settings";

const CSP = "content-security-policy";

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
  // Without its setting the sign-in page is an address like any other wrong one: the same page, status and policy.
  if (!isSignInOn() && [SIGN_IN_PAGE, FINISH_PATH].includes(request.nextUrl.pathname)) {
    const response = NextResponse.rewrite(new URL("/_sign-in-is-off", request.url));
    response.headers.set(CSP, contentSecurityPolicy(options));
    return response;
  }
  if (!usesNonce(request.nextUrl.pathname)) {
    const response = NextResponse.next();
    response.headers.set(CSP, contentSecurityPolicy(options));
    // The header asks on each request who is signed in, so Next.js marks each page "no-store". A browser may then
    // not bring the page back with Back, and a chat would be lost. Only a person with our cookies needs that mark.
    if (!isSignInOn() || request.cookies.size === 0)
      response.headers.set("cache-control", "private, no-cache");
    return response;
  }
  const nonce = btoa(crypto.randomUUID());
  const policy = contentSecurityPolicy({ ...options, nonce });
  // Next.js reads the nonce from the request's policy and puts it on every script it renders.
  const headers = new Headers(request.headers);
  headers.set(CSP, policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set(CSP, policy);
  return response;
}

export const config = {
  matcher: [
    // Every address, the API's too, when the request names a server action.
    { source: "/:path*", has: [{ type: "header", key: "next-action" }] },
    {
      // Pages only: not the API proxy, build assets or prefetches (which aren't documents).
      source: "/((?!api(?:/|$)|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
