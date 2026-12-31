// The browser's way to the backend: /api/v1/me here is GET {API_BASE_URL}/v1/me there.
// Owned by house-template-nextjs; the work is in src/lib/api/proxy.ts.
import { refusal } from "@/lib/api/allowed";
import { forward, problem } from "@/lib/api/proxy";
import { visitorCode, visitorHeaders } from "@/lib/api/visitor";
import { backendCredentials, isAboutPerson } from "@/lib/auth";
import { watchCall } from "@/lib/errors/calls";
import { isFromOurPage } from "@/lib/signIn/sameSite";
import { isSignInOn, signInSettings } from "@/lib/signIn/settings";

async function handle(request: Request, { params }: RouteContext<"/api/[...path]">) {
  // Only the calls in src/lib/api/allowed.ts, which is this project's own file.
  const refused = refusal(request);
  if (refused) return refused;
  const { pathname } = new URL(request.url);
  // A cookie makes this call count as the person's own, so another website must not be able to make it.
  const changes = !["GET", "HEAD"].includes(request.method);
  if (changes && isSignInOn() && isAboutPerson(pathname)) {
    if (!isFromOurPage(request, signInSettings().siteOrigin))
      return problem(403, "Forbidden", "This call did not come from a page of this website.");
  }
  const watch = watchCall(pathname, visitorCode(request.headers));
  const { path } = await params;
  let person: Record<string, string>;
  try {
    person = await backendCredentials(pathname);
  } catch {
    watch.onEnd(503, "answered");
    return problem(503, "Service Unavailable", "Sign-in is not available right now.");
  }
  try {
    return await forward(request, path, {
      baseUrl: process.env.API_BASE_URL,
      // And a code for the visitor, for the API's limits (src/lib/api/visitor.ts).
      credentials: { ...person, ...visitorHeaders(request.headers) },
      watch,
    });
  } catch (error) {
    // Our own code broke. Next.js answers with a 500 and prints the error.
    watch.onEnd(500, "answered");
    throw error;
  }
}

export { handle as DELETE, handle as GET, handle as PATCH, handle as POST, handle as PUT };
