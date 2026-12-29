import { expect, test } from "@playwright/test";
import { spawn } from "node:child_process";
import { createServer, request, type IncomingHttpHeaders, type RequestListener } from "node:http";
import type { AddressInfo } from "node:net";

// No number plate reaches a trace or the console of the web server (#268). This starts its own copy of the built
// server, with a stand-in collector that keeps everything it is sent, and a stand-in API that fails.

// The plate in every way that it can be written: MK15CLI, MK15 CLI, mk15cli, MK15%20CLI.
const PLATE = /mk15(?:%20|[ +_-])*cli/gi;

async function listen(handler: RequestListener) {
  const server = createServer(handler);
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return { server, port: (server.address() as AddressInfo).port };
}

async function freePort() {
  const { server, port } = await listen(() => {});
  await new Promise((done) => server.close(done));
  return port;
}

type Call = { method?: string; headers?: Record<string, string>; body?: string };

/** A request with its path sent exactly as written, which `fetch` would tidy first. */
function send(port: number, path: string, { method = "GET", headers, body }: Call = {}) {
  return new Promise<number>((done, failed) => {
    const sent = request({ host: "127.0.0.1", port, path, method, headers }, (reply) => {
      reply.resume();
      reply.on("end", () => done(reply.statusCode ?? 0));
    });
    sent.on("error", failed);
    sent.end(body);
  });
}

/** Our own copy of the built server, and everything that it prints. */
async function startWeb(env: Record<string, string> = {}) {
  const port = await freePort();
  let output = "";
  const web = spawn("node", [".next/standalone/server.js"], {
    env: {
      NODE_ENV: "production",
      PATH: process.env.PATH,
      PORT: String(port),
      HOSTNAME: "127.0.0.1",
      NEXT_TELEMETRY_DISABLED: "1",
      ...env,
    },
  });
  web.stdout.on("data", (part) => (output += part));
  web.stderr.on("data", (part) => (output += part));
  return { port, output: () => output, stop: () => web.kill() };
}

test("old links, a missing page and failed API calls leave no number plate behind", async ({}, info) => {
  test.skip(info.project.name !== "light", "No browser is used, so once is enough.");
  // A busy computer can take a while to start the server.
  test.setTimeout(90_000);
  const patient = { timeout: 30_000 };

  // Latin-1 keeps every byte, and the words inside an OTLP message stay readable.
  let traces = "";
  const collector = await listen((incoming, reply) => {
    incoming.on("data", (part: Buffer) => (traces += part.toString("latin1")));
    incoming.on("end", () => reply.writeHead(200).end());
  });
  const received: IncomingHttpHeaders[] = [];
  const addresses: string[] = [];
  const api = await listen((incoming, reply) => {
    received.push(incoming.headers);
    addresses.push(incoming.url ?? "");
    // A quote check gets no answer at all, and everything else gets an error that names the car.
    if (incoming.url?.includes("quote")) incoming.socket.destroy();
    else reply.writeHead(500, { "content-type": "application/json" }).end('{"error":"MK15CLI"}');
  });

  const web = await startWeb({
    API_BASE_URL: `http://127.0.0.1:${api.port}`,
    OTEL_EXPORTER_OTLP_ENDPOINT: `http://127.0.0.1:${collector.port}`,
    OTEL_BSP_SCHEDULE_DELAY: "100",
  });
  const { port } = web;

  try {
    await expect.poll(web.output, patient).toContain("Ready in");

    // What a person's browser, another program or an old bookmark could send.
    const fromOutside = {
      traceparent: "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
      tracestate: "car=MK15CLI",
      baggage: "car=MK15CLI",
      referer: "http://example.test/cases/MK15CLI",
    };
    const json = {
      method: "POST",
      headers: { "content-type": "application/json", ...fromOutside },
      body: JSON.stringify({ registrationNumber: "MK15 CLI" }),
    };
    const action = {
      method: "POST",
      headers: { "next-action": "MK15CLI", "content-type": "text/plain" },
      body: "[]",
    };
    const calls: [string, number, Call?][] = [
      // An old car link and an old card link, as typed and as the router asks for them.
      ["/cases/MK15CLI", 307],
      ["/cases/mk15%20cli?from=MK15CLI", 307, { headers: { RSC: "1" } }],
      ["/cases/MK15CLI/card", 307],
      // Mistyped addresses.
      ["/MK15CLI", 404],
      ["/mk15cli/again", 404, { headers: { RSC: "1" } }],
      ["/about/MK15%20CLI", 404],
      ["//MK15CLI", 308],
      ["/about?reg=MK15CLI", 200, { headers: fromOutside }],
      ["/_next/static/MK15CLI.js", 404],
      // Made by hand: a picture that is not ours, and a server action that does not exist.
      ["/_next/image?url=%2FMK15CLI&w=64&q=75", 400],
      ["/_next/image?url=http%3A%2F%2Fmk15cli%2F&w=64&q=75", 400],
      ["/MK15CLI", 404, action],
      ["/about", 404, action],
      ["/favicon.ico", 404, action],
      ["/about", 404, { ...action, headers: { ...action.headers, "next-router-prefetch": "1" } }],
      // API calls that are refused, or that fail.
      ["/api/v1/vehicles/MK15CLI", 404],
      ["/api/v1/vehicles/audit?reg=MK15CLI", 500, json],
      ["/api/v1/verifiers/quote-check", 502, json],
    ];
    for (const [path, status, call] of calls) {
      expect(await send(port, path, call), path).toBe(status);
    }

    // The pictures on our pages still load.
    let pictures = 0;
    for (const page of ["/", "/about", "/pricing", "/privacy"]) {
      const html = await (await fetch(`http://127.0.0.1:${port}${page}`)).text();
      for (const [address] of html.matchAll(/\/_next\/image\?url=[^"\s]+/g)) {
        expect(await send(port, address.replaceAll("&amp;", "&")), address).toBe(200);
        pictures += 1;
      }
    }
    expect(pictures).toBeGreaterThan(0);

    // Spans are sent in the order that they end, so this one arrives after all the others.
    await send(port, "/privacy");
    await expect.poll(() => traces, patient).toContain("GET /privacy");

    expect(traces.match(PLATE) ?? []).toEqual([]);
    expect(web.output().match(PLATE) ?? []).toEqual([]);
    // The search read something: our own paths are kept, and others are replaced.
    expect(traces).toContain("/api/v1/verifiers/quote-check");
    expect(traces).toContain("/{redacted}");

    // No query goes on to the API: no page call has one.
    expect(addresses).toEqual(["/v1/vehicles/audit", "/v1/verifiers/quote-check"]);

    // The API gets the trace that it belongs to, and none of what the caller put beside it.
    expect(received).toHaveLength(2);
    for (const headers of received) {
      expect(headers.traceparent).toContain("4bf92f3577b34da6a3ce929d0e0e4736");
      expect(headers).not.toHaveProperty("tracestate");
      expect(headers).not.toHaveProperty("baggage");
    }
  } finally {
    web.stop();
    collector.server.close();
    api.server.close();
  }
});

test("no line in the console holds the address of a call, and an error is still useful", async ({}, info) => {
  test.skip(info.project.name !== "light", "No browser is used, so once is enough.");
  test.setTimeout(60_000);
  const patient = { timeout: 30_000 };
  // Not an address, so our own code fails when it calls the API.
  const web = await startWeb({ API_BASE_URL: "MK15CLI" });
  const starts = ["", "/", "/about", "/cases", "/%5Fnext", "/api%2Fv1", "/\\", "/_next/image"];
  for (const name of ["api", "_next", "_next/data/x", "_next/static", "_next/static/media"]) {
    starts.push(`/${name}`, `/${name.toUpperCase()}`, `//${name}`);
  }
  const ends = ["/MK15CLI", "//mk15%20cli", "%2FMK15+CLI", "%0AMK15CLI", "?reg=MK15CLI"];
  ends.push("?url=%2FMK15CLI&w=64&q=75", "?url=%2F_next%2Fstatic%2Fmedia%2Fx%0AMK15CLI&w=64&q=75");
  const kinds: Record<string, string>[] = [
    { "content-length": "2048" },
    { "transfer-encoding": "chunked" },
    { "content-length": "2048", "next-action": "x" },
    { "transfer-encoding": "chunked", "next-action": "x" },
  ];

  try {
    await expect.poll(web.output, patient).toContain("Ready in");
    const calls = starts.flatMap((start) =>
      ends.flatMap((end) => kinds.map((headers) => ({ path: start + end, headers }))),
    );
    while (calls.length > 0) {
      await Promise.all(
        calls
          .splice(0, 50)
          .filter(({ path }) => path.startsWith("/"))
          .map(({ path, headers }) =>
            send(web.port, path, { method: "POST", headers, body: "x".repeat(2048) }),
          ),
      );
    }

    // Not addresses at all, which make other messages. Some get no answer.
    for (const path of [
      "*MK15CLI",
      "*?reg=MK15CLI",
      "http://x:MK15CLI/",
      "//x:MK15CLI/",
      "x:/MK15CLI",
    ]) {
      await send(web.port, path).catch(() => {});
    }
    const forged = "/_next/static/media/x\n    at MK15CLI\n    at x (/MK15CLI:1:1)";
    await send(web.port, `/_next/image?url=${encodeURIComponent(forged)}&w=64&q=75`);
    await send(web.port, `/${"a-".repeat(3_000)}MK15CLI`);

    // A fault in our own code still shows its kind, and where it happened.
    expect(await send(web.port, "/api/v1/vehicles/audit", { method: "POST", body: "{}" })).toBe(
      500,
    );
    await expect
      .poll(web.output, patient)
      .toMatch(/^TypeError ERR_INVALID_URL\n {4}at \/.+\/\.next\/server\/.+:\d+:\d+$/m);
    expect(web.output()).toContain("A message is hidden here");
    const lines = web.output().split("\n");
    expect(new Set(lines.filter((line) => line.match(PLATE)))).toEqual(new Set());
  } finally {
    web.stop();
  }
});

test("the console says why the API gave no answer, and never its address", async ({}, info) => {
  test.skip(info.project.name !== "light", "No browser is used, so once is enough.");
  test.setTimeout(60_000);
  const patient = { timeout: 30_000 };
  const call = { method: "POST", body: JSON.stringify({ registrationNumber: "MK15 CLI" }) };
  // The first answer is cut before it starts, and the second in the middle.
  const api = await listen((incoming, reply) => {
    // Read first: a connection that closes with words unread gives another code.
    incoming.resume().on("end", () => {
      if (incoming.url?.includes("quote")) incoming.socket.end();
      else
        reply.writeHead(200).write("MK15CLI", () => setTimeout(() => incoming.socket.end(), 200));
    });
  });
  const nothing = await freePort();
  const refused = await startWeb({ API_BASE_URL: `http://127.0.0.1:${nothing}/MK15CLI` });
  const cut = await startWeb({ API_BASE_URL: `http://127.0.0.1:${api.port}/MK15CLI` });

  try {
    await expect.poll(refused.output, patient).toContain("Ready in");
    await expect.poll(cut.output, patient).toContain("Ready in");

    expect(await send(refused.port, "/api/v1/vehicles/audit", call)).toBe(502);
    await expect.poll(refused.output, patient).toMatch(/^TypeError ECONNREFUSED$/m);
    expect(await send(cut.port, "/api/v1/verifiers/quote-check", call)).toBe(502);
    await expect.poll(cut.output, patient).toMatch(/^TypeError UND_ERR_SOCKET$/m);
    const half = await fetch(`http://127.0.0.1:${cut.port}/api/v1/vehicles/audit`, call);
    await expect(half.text()).rejects.toThrow();
    await expect.poll(cut.output, patient).toMatch(/^Error UND_ERR_SOCKET$/m);

    for (const [web, port] of [
      [refused, nothing],
      [cut, api.port],
    ] as const) {
      expect(web.output()).not.toContain(String(port));
      expect(web.output().match(PLATE) ?? []).toEqual([]);
    }
  } finally {
    refused.stop();
    cut.stop();
    api.server.close();
  }
});
