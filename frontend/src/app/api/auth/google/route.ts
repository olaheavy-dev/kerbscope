// Gives the address of Google's sign-in page (#567). The page goes there itself.
import { answerFailure, readCall, refusedCall } from "@/lib/signIn/handle";
import { attemptIn, returnPath, SIGN_IN_CALLS } from "@/lib/signIn/paths";

export async function POST(request: Request) {
  const refused = refusedCall(request);
  if (refused) return refused;
  const { to, attempt } = await readCall(request);
  const { googleAddress } = await import("@/lib/signIn/neon");
  try {
    const url = await googleAddress(returnPath(to), attemptIn(attempt));
    return Response.json({ url }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return answerFailure(error, SIGN_IN_CALLS.google, request.headers);
  }
}
