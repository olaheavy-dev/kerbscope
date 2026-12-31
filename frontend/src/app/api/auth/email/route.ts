// Sends a sign-in link (#567). Next.js picks this route before /api/[...path], so nothing here reaches the API.
import { visitorCode } from "@/lib/api/visitor";
import { emailAddress } from "@/lib/signIn/emailAddress";
import { countEmail } from "@/lib/signIn/emailLimits";
import { answer, answerFailure, readCall, refusedCall } from "@/lib/signIn/handle";
import { isNeverSent } from "@/lib/signIn/neonCalls";
import { attemptIn, returnPath, SIGN_IN_CALLS } from "@/lib/signIn/paths";
import { signInSettings } from "@/lib/signIn/settings";

export async function POST(request: Request) {
  const refused = refusedCall(request);
  if (refused) return refused;
  const { email, to, attempt } = await readCall(request);
  const address = emailAddress(email);
  if (!address) return answer("wrong-email");
  const counted = countEmail(address, visitorCode(request.headers), signInSettings().limits);
  if ("limit" in counted) return answer(counted.limit);
  const { sendLink } = await import("@/lib/signIn/neon");
  try {
    if (await sendLink(address, returnPath(to), attemptIn(attempt))) return answer("sent");
    counted.noEmail();
    return answer("wrong-email");
  } catch (error) {
    // Otherwise it stays counted: when Neon is only slow, the email can still go out.
    if (isNeverSent(error)) counted.giveBack();
    return answerFailure(error, SIGN_IN_CALLS.email, request.headers);
  }
}
