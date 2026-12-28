// @vitest-environment node
import { execFile } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { promisify } from "node:util";
import { browserPorts, checkServer, verifyStarted } from "./browser-ports";

it("keeps the three defaults and moves all of them together", () => {
  expect(browserPorts(undefined)).toEqual({ web: 3100, page: 3101, api: 5101 });
  expect(browserPorts("7200")).toEqual({ web: 7200, page: 7201, api: 9201 });
  expect(browserPorts("63534").api).toBe(65535);
});

it.each(["", "0", "1023", "65536", "63535", "-1", "12.3", "3100x", " 4100", "0x1234"])(
  "rejects an invalid starting port %j before a server starts",
  (input) => expect(() => browserPorts(input)).toThrow(/E2E_PORT/),
);

afterEach(() => vi.unstubAllGlobals());

it("checks the page before tests, without following redirects", async () => {
  const get = vi.fn().mockResolvedValue(new Response("<title>Kerbscope: check a car</title>"));
  vi.stubGlobal("fetch", get);
  await checkServer(7200, "web");
  expect(get).toHaveBeenCalledWith(
    "http://127.0.0.1:7200/",
    expect.objectContaining({ redirect: "error" }),
  );
});

it("checks that the journey API uses made-up cars", async () => {
  const get = vi.fn().mockResolvedValue(
    Response.json({
      status: "ok",
      service: "kerbscope-api",
      providers: { dvla: "mock", dvsa: "mock" },
    }),
  );
  vi.stubGlobal("fetch", get);
  await checkServer(9201, "api");
  expect(get).toHaveBeenCalledWith("http://127.0.0.1:9201/health/live", expect.anything());
});

it.each([
  ["web", new Response("<title>Another site</title>Kerbscope")],
  ["web", new Response("<title>Kerbscope: error</title>", { status: 500 })],
  ["web", Response.redirect("https://example.com/")],
  ["api", new Response("an error page")],
  [
    "api",
    Response.json({ status: "ok", service: "other", providers: { dvla: "mock", dvsa: "mock" } }),
  ],
  [
    "api",
    Response.json({
      status: "ok",
      service: "kerbscope-api",
      providers: { dvla: "mock", dvsa: "live" },
    }),
  ],
] as const)("stops for an unexpected %s reply and names the port", async (kind, reply) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply));
  await expect(checkServer(7100, kind)).rejects.toThrow(/7100.*E2E_PORT/);
});

it("stops on a connection failure", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  await expect(checkServer(4100, "web")).rejects.toThrow(/4100.*E2E_PORT/);
});

// Run the real config and reporter. A busy port must fail even without CI, before a
// single HTTP request. Keep snapshot writes off even if this protection regresses.
it("refuses another server before starting a test and explains how to change ports", async () => {
  let requests = 0;
  const server = createServer((_, reply) => {
    requests++;
    reply.end("<title>Kerbscope: an older build</title>");
  });
  const output = await mkdtemp(join(tmpdir(), "kerbscope-port-"));
  server.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Expected a TCP listener");
    const port = address.port;
    // Some systems assign a port too high for the start of a range. Occupy its API port instead.
    const api = port > 63534;
    const cli = createRequire(import.meta.url).resolve("@playwright/test/cli");
    const result = await promisify(execFile)(
      process.execPath,
      [
        cli,
        "test",
        "--config",
        api ? "playwright.journeys.config.ts" : "playwright.config.ts",
        api ? "sample-cars.spec.ts" : "pages.spec.ts",
        "--output",
        output,
        "--update-snapshots=none",
        "--workers=1",
        "--max-failures=1",
      ],
      {
        env: {
          NODE_ENV: "test",
          PATH: process.env.PATH,
          E2E_PORT: String(api ? port - 2001 : port),
        },
        timeout: 15000,
      },
    ).then(
      () => "tests started",
      (error: { stdout: string; stderr: string }) => (error.stdout + error.stderr).trim(),
    );
    expect(result).toBe(
      `Port ${port} is busy. Set E2E_PORT to another free starting port and try again.`,
    );
    expect(requests).toBe(0);
  } finally {
    server.close();
    await rm(output, { recursive: true, force: true });
  }
}, 20000);

it.each(["web", "api"] as const)(
  "refuses the other worktree's %s if it wins the race to bind",
  async (kind) => {
    const get = vi.fn().mockResolvedValue(new Response("<title>Kerbscope: older build</title>"));
    vi.stubGlobal("fetch", get);
    await expect(verifyStarted(7100, kind, 0)).rejects.toThrow(/7100.*E2E_PORT/);
    expect(get).not.toHaveBeenCalled();
  },
);
