// The browser's way to the backend: /api/v1/me here is GET {API_BASE_URL}/v1/me there.
// Owned by house-template-nextjs; the work is in src/lib/api/proxy.ts.
import { refusal } from "@/lib/api/allowed";
import { forward, problem } from "@/lib/api/proxy";
import { visitorCode, visitorHeaders } from "@/lib/api/visitor";
import { backendCredentials, isAboutPerson } from "@/lib/auth";
import { watchCall } from "@/lib/errors/calls";
import { withOurAnswer } from "@/lib/saved/saveCar";
import { ACCOUNT_HEADER, OTHER_ACCOUNT } from "@/lib/signIn/paths";
import { isFromOurPage } from "@/lib/signIn/sameSite";
import { isSignInOn, signInSettings } from "@/lib/signIn/settings";

async function handle(request: Request, { params }: RouteContext<"/api/[...path]">) {
  // Only the calls in src/lib/api/allowed.ts, which is this project's own file.
  const refused = refusal(request);
  if (refused) return refused;
  const { pathname } = new URL(request.url);
  // A cookie makes this call count as the person's own, so another website must not be able to make it.
  const changes = !["GET", "HEAD"].includes(request.method);
  const isPersonal = isSignInOn() && isAboutPerson(pathname);
  if (changes && isPersonal) {
    if (!isFromOurPage(request, signInSettings().siteOrigin))
      return problem(403, "Forbidden", "This call did not come from a page of this website.");
  }
  const watch = watchCall(pathname, visitorCode(request.headers));
  // The page was drawn for one account, and another one can be signed in since (src/lib/saved/person.ts).
  if (isPersonal) {
    const { accountCode } = await import("@/lib/signIn/neon");
    const now = await accountCode();
    // Without an account we cannot tell whose session it is, so its token must not be used.
    if (!now) {
      watch.onEnd(401, "answered");
      return problem(401, "Unauthorized", "Nobody is signed in.");
    }
    if (now !== request.headers.get(ACCOUNT_HEADER)) {
      watch.onEnd(OTHER_ACCOUNT, "answered");
      return problem(OTHER_ACCOUNT, "Precondition Failed", "Another account is signed in now.");
    }
  }
  const { path } = await params;
  let person: Record<string, string>;
  try {
    person = await backendCredentials(pathname);
  } catch {
    watch.onEnd(503, "answered");
    return problem(503, "Service Unavailable", "Sign-in is not available right now.");
  }
  // 401 from here always means that nobody is signed in, and nothing else does (#586).
  if (isPersonal && !person.Authorization) {
    watch.onEnd(401, "answered");
    return problem(401, "Unauthorized", "Nobody is signed in.");
  }
  try {
    const options = {
      baseUrl: process.env.API_BASE_URL,
      // And a code for the visitor, for the API's limits (src/lib/api/visitor.ts).
      credentials: { ...person, ...visitorHeaders(request.headers) },
      watch,
    };
    let sent = request;
    if (isPersonal && pathname === "/api/v1/cases/save-car") {
      const made = await withOurAnswer(request, options);
      if (made instanceof Response) return made;
      sent = made;
    }
    const answer = await forward(sent, path, options);
    if (!isPersonal || answer.status !== 401) return answer;
    // The person is signed in, but the API did not take their token: Neon's keys changed, or the API could not read
    // them. "Signed out" would be wrong. The next try gets a new token.
    await answer.body?.cancel();
    const { forgetPersonToken } = await import("@/lib/signIn/neon");
    await forgetPersonToken();
    return problem(503, "Service Unavailable", "Sign-in is not available right now.");
  } catch (error) {
    // Our own code broke. Next.js answers with a 500 and prints the error.
    watch.onEnd(500, "answered");
    throw error;
  }
}

export { handle as DELETE, handle as GET, handle as PATCH, handle as POST, handle as PUT };
