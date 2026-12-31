// @vitest-environment node
import { SignInUnavailable, TooManyTries } from "@/lib/signIn/neonCalls";

import { GET, POST } from "./route";

// Which calls say who is signed in, and what happens to the others while Neon does not answer (#567).

const personToken = vi.hoisted(() => vi.fn<() => Promise<string | undefined>>());
vi.mock("@/lib/signIn/neon", () => ({ personToken }));
// Step 5 adds the calls about saved cars to the list. Until then the list refuses them, so it is open here.
vi.mock("@/lib/api/allowed", async (original) => ({
  ...(await original()),
  refusal: () => undefined,
}));

const SITE = "https://www.example.com";
const fetched = vi.fn<typeof fetch>();

function call(path: string, headers: Record<string, string> = { origin: SITE }, method = "POST") {
  const request = new Request(`${SITE}${path}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: method === "GET" ? undefined : "{}",
  });
  const params = Promise.resolve({ path: path.split("/").slice(2) });
  return (method === "GET" ? GET : POST)(request, { params } as never);
}
const sentToken = () =>
  new Headers(fetched.mock.calls.at(-1)?.[1]?.headers ?? {}).get("authorization");

beforeEach(() => {
  vi.stubEnv("SIGN_IN", "on");
  vi.stubEnv("SITE_ORIGIN", SITE);
  vi.stubEnv("API_BASE_URL", "http://api.test");
  vi.stubGlobal("fetch", fetched);
  fetched.mockReset().mockImplementation(async () => Response.json({}));
  personToken.mockReset().mockResolvedValue("a.b.c");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("sends the token with a call about saved cars", async () => {
  expect((await call("/api/v1/cases/save-car")).status).toBe(200);
  expect(sentToken()).toBe("Bearer a.b.c");
});

it("checks a car without a token, while Neon never answers", async () => {
  personToken.mockReturnValue(new Promise(() => {}));
  for (const path of ["/api/v1/vehicles/audit", "/api/v1/assistant/run"]) {
    expect((await call(path)).status).toBe(200);
    expect(sentToken()).toBeNull();
  }
  expect(personToken).not.toHaveBeenCalled();
});

it("does not pass on a token that the browser sent", async () => {
  await call("/api/v1/vehicles/audit", { origin: SITE, authorization: "Bearer x.y.z" });
  expect(sentToken()).toBeNull();
});

it.each([
  ["Neon does not answer", new SignInUnavailable()],
  ["this visitor asked for too many tokens", new TooManyTries()],
])("says 503, and not signed out, when %s", async (_, error) => {
  personToken.mockRejectedValue(error);
  const reply = await call("/api/v1/cases/save-car");
  expect(reply.status).toBe(503);
  expect((await reply.json()).detail).toBe("Sign-in is not available right now.");
  // No cookie changes, so the person stays signed in.
  expect(reply.headers.has("set-cookie")).toBe(false);
  expect(fetched).not.toHaveBeenCalled();
});

it.each([
  ["another website", { origin: "https://evil.example" }],
  ["no origin", {}],
  ["another part of our domain", { origin: SITE, "sec-fetch-site": "same-site" }],
])("refuses a change to saved cars from %s, before it asks for a token", async (_, headers) => {
  expect((await call("/api/v1/cases/save-car", headers)).status).toBe(403);
  expect(personToken).not.toHaveBeenCalled();
  expect(fetched).not.toHaveBeenCalled();
});
