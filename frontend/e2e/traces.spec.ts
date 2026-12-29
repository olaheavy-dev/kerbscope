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

  const port = await freePort();
  let output = "";
  const web = spawn("node", [".next/standalone/server.js"], {
    env: {
      NODE_ENV: "production",
      PATH: process.env.PATH,
      PORT: String(port),
      HOSTNAME: "127.0.0.1",
      NEXT_TELEMETRY_DISABLED: "1",
      API_BASE_URL: `http://127.0.0.1:${api.port}`,
      OTEL_EXPORTER_OTLP_ENDPOINT: `http://127.0.0.1:${collector.port}`,
      OTEL_BSP_SCHEDULE_DELAY: "100",
    },
  });
  web.stdout.on("data", (part) => (output += part));
  web.stderr.on("data", (part) => (output += part));

  try {
    await expect.poll(() => output, patient).toContain("Ready in");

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

    // Made by hand: a body of 2 KB, with its length and without. Next.js prints the address when it keeps a body
    // for src/proxy.ts and the body is over its limit.
    const answers = new Set<number>();
    for (const [name, value] of [
      ["content-length", "2048"],
      ["transfer-encoding", "chunked"],
    ] as const) {
      const large = { method: "POST", headers: { [name]: value }, body: "x".repeat(2048) };
      const largeAction = { ...large, headers: { ...large.headers, ...action.headers } };
      answers.add(await send(port, "/MK15CLI", large));
      answers.add(await send(port, "/about?reg=MK15CLI", large));
      answers.add(await send(port, "/api/v1/vehicles/MK15CLI", largeAction));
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
    expect(output.match(PLATE) ?? []).toEqual([]);
    expect([...answers], "a call with a body goes to the home page").toEqual([303]);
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
    web.kill();
    collector.server.close();
    api.server.close();
  }
});
