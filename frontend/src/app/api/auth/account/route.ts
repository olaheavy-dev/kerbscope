// Which account is signed in now, as a code (#586), for a page that was open for a while. It reads our own cookie and
// never asks Neon. It is a POST, so that the same guard holds as for the other calls.
import { refusedCall } from "@/lib/signIn/handle";

export async function POST(request: Request) {
  const refused = refusedCall(request);
  if (refused) return refused;
  const { accountCode } = await import("@/lib/signIn/neon");
  return Response.json(
    { account: (await accountCode()) ?? null },
    { headers: { "cache-control": "no-store" } },
  );
}
