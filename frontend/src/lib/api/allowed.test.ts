// @vitest-environment node
import { DELETE, GET, PATCH, POST, PUT } from "@/app/api/[...path]/route";
import * as route from "@/app/api/[...path]/route";

const HANDLERS = { GET, HEAD: GET, POST, PUT, PATCH, DELETE };
type Method = keyof typeof HANDLERS;

const PAGES_USE: [Method, string][] = [
  ["GET", "v1/vehicles/sample-cars"],
  ["HEAD", "v1/vehicles/sample-cars"],
  ["POST", "v1/vehicles/audit"],
  ["POST", "v1/assistant/run"],
  ["POST", "v1/assistant/stream"],
  ["POST", "v1/assistant/ratings"],
  ["POST", "v1/verifiers/quote-check"],
  ["POST", "v1/verifiers/cra-window"],
  ["POST", "v1/finance/check"],
];

const sent = vi.fn<typeof fetch>();

beforeEach(() => {
  sent.mockReset().mockImplementation(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", sent);
  vi.stubEnv("API_BASE_URL", "http://api.test");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** Calls the route as Next.js does: the handler of the method, with the path's decoded segments. */
function call(method: Method, address: string) {
  const request = new Request(`http://frontend.test${address}`, { method });
  const path = new URL(request.url).pathname
    .slice("/api/".length)
    .split("/")
    .map(decodeURIComponent);
  return HANDLERS[method](request, { params: Promise.resolve({ path }) });
}

describe("the paths that the web server passes on", () => {
  it.each(PAGES_USE)("passes on %s %s, without its query", async (method, path) => {
    const response = await call(method, `/api/${path}?a=1`);

    expect(response.status).toBe(204);
    expect(sent).toHaveBeenCalledTimes(1);
    expect(String(sent.mock.calls[0]![0])).toBe(`http://api.test/${path}`);
    expect(sent.mock.calls[0]![1]).toMatchObject({ method });
  });

  it.each<[Method, string]>([
    ["GET", "/api/mcp"],
    ["POST", "/api/mcp"],
    ["DELETE", "/api/mcp"],
    // Sign-in is off here.
    ["GET", "/api/v1/cases/list"],
    ["GET", "/api/v1/cases/no-car"],
    ["POST", "/api/v1/cases/save-car"],
    ["POST", "/api/v1/cases/save-conversation"],
    ["POST", "/api/v1/cases/open-car"],
    ["POST", "/api/v1/cases/delete-car"],
    ["POST", "/api/v1/cases/delete-conversation"],
    // No page calls these.
    ["POST", "/api/v1/cases/delete-no-car"],
    ["POST", "/api/v1/cases/delete-all"],
    ["POST", "/api/v1/knowledge/search"],
    ["GET", "/api/health/live"],
    ["GET", "/api/openapi/v1.json"],
    // The wrong method.
    ["GET", "/api/v1/vehicles/audit"],
    ["HEAD", "/api/v1/vehicles/audit"],
    ["POST", "/api/v1/vehicles/sample-cars"],
    ["PUT", "/api/v1/vehicles/audit"],
    ["PATCH", "/api/v1/assistant/run"],
    ["DELETE", "/api/v1/assistant/ratings"],
    // Other ways to write a path.
    ["POST", "/api/V1/vehicles/audit"],
    ["POST", "/api/v1/vehicles/Audit"],
    ["POST", "/API/v1/vehicles/audit"],
    ["POST", "/api/v1%2Fvehicles%2Faudit"],
    ["POST", "/api/v1/vehicles%2faudit"],
    ["POST", "/api/v1/vehicles%5Caudit"],
    ["POST", "/api/v1/vehicles/%61udit"],
    ["GET", "/api/v1/vehicles/sample%2Dcars"],
    ["POST", "/api/v1/vehicles/audit."],
    ["POST", "/api/v1/vehicles/audit%2e"],
    ["POST", "/api/v1/vehicles/audit;x=1"],
    ["POST", "/api/v1/vehicles/audit%00"],
    // Dots that lead to another path. new URL() resolves them before we see the address.
    ["POST", "/api/v1/../vehicles/audit"],
    ["POST", "/api/v1//vehicles/audit"],
    ["POST", "/api/v1/vehicles/audit/"],
    ["POST", "/api/v1/vehicles"],
    ["POST", "/api/v1/vehicles/audit/more"],
  ])("answers %s %s with 404 and sends nothing", async (method, address) => {
    const response = await call(method, address);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      type: "about:blank",
      title: "Not Found",
      status: 404,
      detail: "No such API path.",
    });
    expect(sent).not.toHaveBeenCalled();
  });

  // Next.js answers OPTIONS itself, with 204 and the methods, only while the route has no handler for it.
  it("leaves OPTIONS to Next.js", () => {
    expect(route).not.toHaveProperty("OPTIONS");
  });

  it("answers 404 for a path that it does not pass on, also with no API set up", async () => {
    vi.stubEnv("API_BASE_URL", "");

    expect((await call("GET", "/api/mcp")).status).toBe(404);
  });
});
