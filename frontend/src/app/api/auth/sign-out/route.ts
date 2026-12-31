// Signs a person out (#567). It always works here, also when Neon does not answer.
import { refusedCall } from "@/lib/signIn/handle";

export async function POST(request: Request) {
  const refused = refusedCall(request);
  if (refused) return refused;
  const { signOut } = await import("@/lib/signIn/neon");
  await signOut();
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}
