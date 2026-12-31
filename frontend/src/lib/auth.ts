import "server-only";

import { isSignInOn } from "@/lib/signIn/settings";

/**
 * The calls about a person's own things: saved cars and the account. Only these say who is calling. Checking a car
 * and asking a question never do, also when the person is signed in, so they never wait for Neon.
 */
const PERSON_CALLS = ["/api/v1/cases", "/api/v1/account"];

export const isAboutPerson = (pathname: string) =>
  PERSON_CALLS.some((call) => pathname === call || pathname.startsWith(`${call}/`));

/**
 * Who is calling, as the backend should hear it, for the call with this address (`/api/v1/...`).
 *
 * With sign-in on, it is Neon's token for the session in the request's cookies (src/lib/signIn/neon.ts). `{}` means
 * that nobody is signed in: the backend then answers 401 on protected routes. It throws when Neon does not
 * answer or this visitor asked for too many tokens, because "signed out" would then be wrong.
 *
 * With sign-in off it fails closed. In production nobody is signed in. In development and tests,
 * `DEV_USER` stands in for a signed-in user through the backend's `X-Dev-User` header, which the
 * backend also ignores in production.
 */
export async function backendCredentials(pathname: string): Promise<Record<string, string>> {
  if (!isAboutPerson(pathname)) return {};
  if (isSignInOn()) {
    const { personToken } = await import("@/lib/signIn/neon");
    const token = await personToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  }
  const devUser = process.env.DEV_USER;
  if (process.env.NODE_ENV !== "production" && devUser) {
    return { "X-Dev-User": devUser };
  }
  return {};
}
