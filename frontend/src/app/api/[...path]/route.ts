// The browser's way to the backend: /api/v1/me here is GET {API_BASE_URL}/v1/me there.
// Owned by house-template-nextjs; the work is in src/lib/api/proxy.ts.
import { refusal } from "@/lib/api/allowed";
import { forward } from "@/lib/api/proxy";
import { visitorCode, visitorHeaders } from "@/lib/api/visitor";
import { backendCredentials } from "@/lib/auth";
import { watchCall } from "@/lib/errors/calls";

async function handle(request: Request, { params }: RouteContext<"/api/[...path]">) {
  // Only the calls in src/lib/api/allowed.ts, which is this project's own file.
  const refused = refusal(request);
  if (refused) return refused;
  const onEnd = watchCall(new URL(request.url).pathname, visitorCode(request.headers));
  const { path } = await params;
  try {
    return await forward(request, path, {
      baseUrl: process.env.API_BASE_URL,
      // And a code for the visitor, for the API's limits (src/lib/api/visitor.ts).
      credentials: {
        ...(await backendCredentials(request.headers)),
        ...visitorHeaders(request.headers),
      },
      onEnd,
    });
  } catch (error) {
    // Our own code broke. Next.js answers with a 500 and prints the error.
    onEnd({ status: 500, how: "answered" });
    throw error;
  }
}

export { handle as DELETE, handle as GET, handle as PATCH, handle as POST, handle as PUT };
