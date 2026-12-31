import { expect, test } from "@playwright/test";

// What the web server passes on to the API (#272), asked of the real server. The other journeys show
// that the calls the pages make still arrive. The API runs as in testing, so it answers /mcp itself:
// only the web server stands in the way here.
const NOT_FOUND = {
  type: "about:blank",
  title: "Not Found",
  status: 404,
  detail: "No such API path.",
};

test("an address that the pages do not use gets the same 404", async ({ request }) => {
  for (const [method, path] of [
    ["GET", "/api/mcp"],
    ["POST", "/api/mcp"],
    ["GET", "/api/v1/cases/list"],
    ["GET", "/api/v1/cases/no-car"],
    ["POST", "/api/v1/cases/open-car"],
    ["POST", "/api/v1/cases/delete-car"],
    ["POST", "/api/v1/cases/delete-no-car"],
    ["POST", "/api/v1/cases/delete-all"],
    ["GET", "/api/health/live"],
    ["GET", "/api/v1/vehicles/audit"],
    ["DELETE", "/api/v1/vehicles/audit"],
    ["GET", "/api/V1/vehicles/sample-cars"],
    ["GET", "/api/v1/vehicles/sample%2Dcars"],
    ["GET", "/api/v1%2Fvehicles%2Fsample-cars"],
  ] as const) {
    const response = await request.fetch(path, { method });
    expect(response.status(), `${method} ${path}`).toBe(404);
    expect(await response.json(), `${method} ${path}`).toEqual(NOT_FOUND);
  }
});

// Next.js writes the address properly before the web server's code runs, and sends nothing until then.
test("a slash too many is sent to the address without it", async ({ request }) => {
  for (const [path, to] of [
    ["/api/v1/vehicles/sample-cars/", "/api/v1/vehicles/sample-cars"],
    ["/api/v1//vehicles/sample-cars", "/api/v1/vehicles/sample-cars"],
    ["/api/mcp/", "/api/mcp"],
  ] as const) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(308);
    expect(response.headers().location, path).toBe(to);
  }
});

test("HEAD goes where GET goes, and Next.js answers OPTIONS itself", async ({ request }) => {
  // The API takes no HEAD, so 405 is its own answer.
  expect((await request.head("/api/v1/vehicles/sample-cars")).status()).toBe(405);
  expect((await request.head("/api/mcp")).status()).toBe(404);

  const options = await request.fetch("/api/mcp", { method: "OPTIONS" });
  expect(options.status()).toBe(204);
  expect(options.headers().allow).toContain("POST");
});
