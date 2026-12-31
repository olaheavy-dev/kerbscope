// Sends a sign-in link (#567). Next.js picks this route before /api/[...path], so nothing here reaches the API.
import { visitorCode } from "@/lib/api/visitor";
import { emailAddress } from "@/lib/signIn/emailAddress";
import { countEmail } from "@/lib/signIn/emailLimits";
import { answer, readCall, recordUnavailable, refusedCall } from "@/lib/signIn/handle";
import { returnPath, SIGN_IN_CALLS } from "@/lib/signIn/paths";
import { signInSettings } from "@/lib/signIn/settings";

export async function POST(request: Request) {
  const refused = refusedCall(request);
  if (refused) return refused;
  const { email, to } = await readCall(request);
  const address = emailAddress(email);
  if (!address) return answer("wrong-email");
  const counted = countEmail(address, visitorCode(request.headers), signInSettings().limits);
  if ("limit" in counted) return answer(counted.limit);
  const { sendLink } = await import("@/lib/signIn/neon");
  try {
    if (await sendLink(address, returnPath(to))) return answer("sent");
    counted.takeBack();
    return answer("wrong-email");
  } catch {
    // It stays counted: when Neon is only slow, the email can still go out.
    recordUnavailable(SIGN_IN_CALLS.email, request.headers);
    return answer("unavailable");
  }
}
