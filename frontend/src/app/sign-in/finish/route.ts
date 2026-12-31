// The end of a sign-in (#567): Neon sends the browser here, and it goes straight on to a page of ours, so nothing
// that Neon put in the address stays in the address bar or in the history.
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { recordUnavailable } from "@/lib/signIn/handle";
import { ATTEMPT_HASH, attemptIn, FINISH_PATH, returnPath, SIGN_IN_PAGE } from "@/lib/signIn/paths";
import { isSignInOn, signInSettings } from "@/lib/signIn/settings";

export async function GET(request: Request) {
  // Without this, Next.js would make the answer once, at build time, when sign-in is off.
  await connection();
  if (!isSignInOn()) notFound();
  const asked = new URL(request.url).searchParams;
  const to = returnPath(asked.get("to"));
  const { finishSignIn } = await import("@/lib/signIn/neon");
  const state = await finishSignIn(asked);
  if (state === "unavailable") recordUnavailable(FINISH_PATH, request.headers);
  // Never from the request's own address, which a caller can choose.
  const next = new URL(state ? SIGN_IN_PAGE : to, signInSettings().siteOrigin);
  if (state) {
    next.searchParams.set("state", state);
    if (to !== "/") next.searchParams.set("to", to);
  }
  // The page finds the chat that waited for this sign-in, or tries the same one again.
  const attempt = attemptIn(asked.get("attempt"));
  if (attempt) next.hash = `${ATTEMPT_HASH}${attempt}`;
  return new Response(null, {
    status: 303,
    headers: { location: next.href, "cache-control": "no-store" },
  });
}
