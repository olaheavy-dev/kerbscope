import "server-only";

// The one file that uses Neon's package, @neon/auth (#567). It is young, so we pin one version and look at what it
// does before we take another. Import this file only when sign-in is on (`await import`): then a server without it
// never loads the package.
//
// How it works: Neon keeps the session, and our cookies hold its secret. The browser never calls Neon, except to
// follow the link in the email or to go through Google. Neon sends it back to FINISH_PATH with a word that is good
// once, and only together with the cookie that this browser got when it asked. So a link works in that browser only.
// https://neon.com/docs/auth/reference/nextjs-server
import { createHmac } from "node:crypto";

import {
  NEON_AUTH_SESSION_CHALLENGE_COOKIE_NAME as CHALLENGE_COOKIE,
  NEON_AUTH_SESSION_COOKIE_NAME as SESSION_COOKIE,
  NEON_AUTH_SESSION_DATA_COOKIE_NAME as DATA_COOKIE,
  validateSessionData,
} from "@neon/auth/server";
import { createNeonAuth, type NeonAuth } from "@neon/auth/next/server";
import { cookies, headers } from "next/headers";

import { visitorCode } from "@/lib/api/visitor";

import { callNeon, type CallKind, SignInUnavailable, TooManyTries } from "./neonCalls";
import { FINISH_PATH, type ReturnState } from "./paths";
import { signInSettings } from "./settings";
import { forgetToken, tokenFor } from "./tokens";

/**
 * How long the package may show who is signed in from its own signed cookie, without a question to Neon. It ends
 * with the session in any case, so a long time here means that no page ever waits for Neon. This cookie only shows a
 * name in the header: what a person may see or change hangs on the token, which Neon gives only for a live session.
 */
const SHOW_FOR_SECONDS = 400 * 24 * 3_600;

let made: { from: string; auth: NeonAuth } | undefined;

function neon(): NeonAuth {
  const { neonUrl, cookieSecret } = signInSettings();
  const from = `${neonUrl} ${cookieSecret}`;
  if (made?.from !== from) {
    const auth = createNeonAuth({
      baseUrl: neonUrl,
      cookies: { secret: cookieSecret, sessionDataTtl: SHOW_FOR_SECONDS },
      // Its lines can hold an address. We write our own (src/lib/errors/log.ts).
      logLevel: "silent",
    });
    made = { from, auth };
  }
  return made.auth;
}

type Answer<Data> = {
  data: Data | null;
  error: { status?: number; code?: string } | null;
};

/** The answer of a call. It throws when Neon is slow, away or broken, or when this visitor asked too often. */
async function ask<Data>(
  call: () => Promise<unknown>,
  kind: CallKind = "sign-in",
): Promise<Answer<Data>> {
  const { callsHour, tokensHour } = signInSettings().limits;
  const visitor = visitorCode(await headers());
  const most = kind === "token" ? tokensHour : callsHour;
  const answer = (await callNeon(kind, visitor, most, call)) as Answer<Data>;
  const status = answer.error?.status ?? 200;
  // 429: Neon can count all our visitors as one, because it sees our server's address.
  if (answer.error && (status >= 500 || status === 429)) throw new SignInUnavailable();
  return answer;
}

/**
 * Version 0.9.0 has these two calls, and its types leave them out. Look again when we take another version:
 * src/lib/signIn/neon.test.ts makes the real calls.
 */
type TokenCall = { token: () => Promise<unknown> };
type EmailLink = {
  magicLink: (asked: {
    email: string;
    callbackURL: string;
    errorCallbackURL: string;
  }) => Promise<unknown>;
};

type Way = "email" | "google";

function finishAddress(way: Way, to: string, attempt?: string): string {
  const url = new URL(FINISH_PATH, signInSettings().siteOrigin);
  url.searchParams.set("way", way);
  url.searchParams.set("to", to);
  if (attempt) url.searchParams.set("attempt", attempt);
  return url.href;
}

/** Faults of our own settings at Neon, which are the same for every address. */
const OUR_FAULTS = [401, 403, 404];

/**
 * Asks Neon to send a link. `false` means that the address has a wrong form. Any other refusal of one address looks
 * the same as a sent email, so that nobody can find out who has an account.
 */
export async function sendLink(email: string, to: string, attempt?: string): Promise<boolean> {
  const address = finishAddress("email", to, attempt);
  const { error } = await ask(() =>
    (neon().signIn as unknown as EmailLink).magicLink({
      email,
      callbackURL: address,
      errorCallbackURL: address,
    }),
  );
  if (!error) return true;
  if (OUR_FAULTS.includes(error.status ?? 0) || /ORIGIN|CALLBACK/.test(error.code ?? ""))
    throw new SignInUnavailable();
  // Better Auth says VALIDATION_ERROR, and the package makes this of it.
  return error.code !== "email_address_invalid";
}

/** The address of Google's page, where the browser goes next. */
export async function googleAddress(to: string, attempt?: string): Promise<string> {
  const address = finishAddress("google", to, attempt);
  const { data } = await ask<{ url?: string }>(() =>
    neon().signIn.social({
      provider: "google",
      callbackURL: address,
      errorCallbackURL: address,
      disableRedirect: true,
    }),
  );
  const url = URL.canParse(data?.url ?? "") ? new URL(data!.url!) : undefined;
  // Our page sends the browser there, so only to Google, or to Neon on the way to it.
  const known = ["https://accounts.google.com", new URL(signInSettings().neonUrl).origin];
  if (!url || !known.includes(url.origin)) throw new SignInUnavailable();
  return url.href;
}

/** Ends a sign-in with what Neon put in the address. Gives nothing when the person is signed in now. */
export async function finishSignIn(from: URLSearchParams): Promise<ReturnState | undefined> {
  const isGoogle = from.get("way") === "google";
  const failed = isGoogle ? "google-failed" : "expired";
  const error = from.get("error");
  // Google's word for a person who pressed Cancel: https://www.rfc-editor.org/rfc/rfc6749#section-4.1.2.1
  if (error) return isGoogle && error === "access_denied" ? "google-cancelled" : failed;
  const verifier = from.get("neon_auth_session_verifier");
  if (!verifier) return failed;
  const jar = await cookies();
  if (!jar.has(CHALLENGE_COOKIE)) return isGoogle ? failed : "unusable";

  const old = jar.get(SESSION_COOKIE)?.value;
  try {
    const { data } = await ask<{ session?: unknown }>(async () => {
      // The person before goes first. The package can stop halfway, and must not leave their name beside a new session.
      // The challenge stays, because the exchange needs it.
      if (old) forgetToken(old);
      await clearCookies([SESSION_COOKIE, DATA_COOKIE]);
      return neon().getSession({
        query: { neon_auth_session_verifier: verifier, disableCookieCache: "true" },
      } as object);
    });
    if (!data?.session) return failed;
  } catch (error) {
    return error instanceof TooManyTries ? "limit-tries" : "unavailable";
  }
  // The package asks Neon twice, and says nothing when only the second fails. Then nobody would seem signed in.
  if (await signedInEmail()) return;
  await clearCookies();
  return "unavailable";
}

/** The person who is signed in, from our own signed cookie. It never asks Neon. */
async function signedInUser(): Promise<{ id?: string; email?: string } | undefined> {
  const jar = await cookies();
  const data = jar.get(DATA_COOKIE)?.value;
  if (!data || !jar.get(SESSION_COOKIE)?.value) return;
  const { valid, payload } = await validateSessionData(data, signInSettings().cookieSecret);
  const { user } = (valid && payload ? payload : {}) as {
    user?: { id?: string; email?: string } | null;
  };
  return user ?? undefined;
}

export const signedInEmail = async () => (await signedInUser())?.email;

/**
 * A code for the account that is signed in, for our own pages (src/lib/saved/person.ts). It is the same for one
 * account, and nobody can make the id or the email address from it.
 */
export async function accountCode(): Promise<string | undefined> {
  const id = (await signedInUser())?.id;
  if (!id) return;
  return createHmac("sha256", signInSettings().cookieSecret)
    .update(`account ${id}`)
    .digest("base64url");
}

/**
 * The token for our API, or nothing when nobody is signed in. Only in a Route Handler, which may set cookies. It
 * throws when Neon is away or this visitor asked for too many. Then the person stays signed in.
 */
export async function personToken(): Promise<string | undefined> {
  const session = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!session) return;
  return tokenFor(session, async () => {
    const { data, error } = await ask<{ token?: string }>(
      () => (neon() as unknown as TokenCall).token(),
      "token",
    );
    // The session has ended at Neon, so the header must not go on showing a name.
    if (error?.status === 401) await clearCookies();
    return data?.token || undefined;
  });
}

/** Our API refused the token that we kept, so the next call asks Neon for a new one. */
export async function forgetPersonToken() {
  const session = (await cookies()).get(SESSION_COOKIE)?.value;
  if (session) forgetToken(session);
}

/** Signs out here at once, also when Neon does not answer. */
export async function signOut() {
  const session = (await cookies()).get(SESSION_COOKIE)?.value;
  if (session) {
    forgetToken(session);
    await ask(() => neon().signOut()).catch(() => {});
    // Again: a call about saved cars in between got a new token while the session still lived.
    forgetToken(session);
  }
  await clearCookies();
}

async function clearCookies(names = [SESSION_COOKIE, DATA_COOKIE, CHALLENGE_COOKIE]) {
  const jar = await cookies();
  for (const name of names)
    // A browser takes a change to a "__Secure-" cookie only with `secure`.
    jar.set(name, "", { path: "/", maxAge: 0, secure: true, httpOnly: true, sameSite: "lax" });
}
