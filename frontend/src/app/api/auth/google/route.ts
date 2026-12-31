// Gives the address of Google's sign-in page (#567). The page goes there itself.
import { answer, readCall, recordUnavailable, refusedCall } from "@/lib/signIn/handle";
import { returnPath, SIGN_IN_CALLS } from "@/lib/signIn/paths";

export async function POST(request: Request) {
  const refused = refusedCall(request);
  if (refused) return refused;
  const { to } = await readCall(request);
  const { googleAddress } = await import("@/lib/signIn/neon");
  try {
    const url = await googleAddress(returnPath(to));
    return Response.json({ url }, { headers: { "cache-control": "no-store" } });
  } catch {
    recordUnavailable(SIGN_IN_CALLS.google, request.headers);
    return answer("unavailable");
  }
}
