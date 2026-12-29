import createClient from "openapi-fetch";
import type { paths } from "./schema";

// Node needs an absolute URL. Forward the typed request to the test's fetch stub.
export const api = createClient<paths>({
  baseUrl: "http://frontend.test/api",
  fetch: async (request) => {
    const body = request.body ? await request.text() : undefined;
    request.signal.throwIfAborted();
    return fetch(new URL(request.url).pathname, {
      method: request.method,
      headers: request.headers,
      signal: request.signal,
      body,
    });
  },
});
