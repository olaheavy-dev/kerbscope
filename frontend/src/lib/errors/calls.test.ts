// @vitest-environment node
import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { POST } from "@/app/api/[...path]/route";
import { onRequestError } from "@/instrumentation";
import { visitorCode } from "@/lib/api/visitor";

import { forgetForTests, record } from "./log";

const PLATE = "MK15CLI";
const REFERENCE = "4bf92f3577b34da6a3ce929d0e0e4736";

let server: Server;
let answer: RequestListener;
let lines: Record<string, unknown>[];

beforeEach(async () => {
  forgetForTests();
  lines = [];
  server = createServer((request, response) => {
    request.resume().on("end", () => answer(request, response));
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  vi.stubEnv("API_BASE_URL", `http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  vi.stubEnv("NEXT_RUNTIME", "nodejs");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(process.stdout, "write").mockImplementation((text) => {
    lines.push(JSON.parse(String(text)));
    return true;
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  server.closeAllConnections();
  server.close();
});

function call(path = "vehicles/audit", signal?: AbortSignal, address?: string) {
  const request = new Request(`http://frontend.test/api/v1/${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": PLATE,
      ...(address && { "x-forwarded-for": address }),
    },
    body: JSON.stringify({ registrationNumber: PLATE }),
    signal,
  });
  return POST(request, { params: Promise.resolve({ path: ["v1", ...path.split("/")] }) });
}
const settled = () => new Promise((done) => setTimeout(done, 50));
/** The clock that the time taken is read from moves on by this much. */
const pass = (ms: number) => {
  const now = performance.now.bind(performance);
  vi.spyOn(performance, "now").mockImplementation(() => now() + ms);
};

describe("a call to the API", () => {
  it("that fails makes one line, with the reference that the person gets", async () => {
    const problem = JSON.stringify({ title: PLATE, detail: PLATE, traceId: REFERENCE });
    answer = (_, response) =>
      response.writeHead(500, { "content-type": "application/problem+json" }).end(problem);
    const response = await call();
    expect(await response.text()).toBe(problem);
    expect(lines).toEqual([
      {
        event: "kerbscope-error",
        kind: "api-failed",
        place: "/api/v1/vehicles/audit",
        status: 500,
        ms: expect.any(Number),
        reference: REFERENCE,
        version: null,
      },
    ]);
  });

  it.each([
    ["another form", JSON.stringify({ traceId: PLATE })],
    ["no JSON", PLATE],
    ["a very long answer", JSON.stringify({ x: "x".repeat(100_000), traceId: REFERENCE })],
    ["nothing", ""],
  ])("that fails with %s makes a line without a reference", async (_, text) => {
    answer = (_, response) => response.writeHead(503).end(text);
    expect(await (await call()).text()).toBe(text);
    expect(lines).toMatchObject([{ status: 503, reference: null }]);
    expect(JSON.stringify(lines)).not.toContain(PLATE);
  });

  it.each([200, 204, 400, 404, 413, 429])("with a normal answer makes none: %i", async (status) => {
    answer = (_, response) => response.writeHead(status).end();
    await (await call()).text();
    expect(lines).toEqual([]);
  });

  it("makes a line when the API is down, or not set", async () => {
    vi.stubEnv("API_BASE_URL", "http://127.0.0.1:1");
    expect((await call()).status).toBe(502);
    vi.stubEnv("API_BASE_URL", "");
    expect((await call()).status).toBe(503);
    expect(lines).toMatchObject([
      { kind: "api-failed", status: 502 },
      { kind: "api-failed", status: 503 },
    ]);
  });

  it("makes a line when our own code for the call breaks", async () => {
    vi.stubEnv("API_BASE_URL", PLATE);
    await expect(call()).rejects.toThrow();
    expect(lines).toMatchObject([{ kind: "api-failed", status: 500, reference: null }]);
  });

  it("that stops halfway makes one line", async () => {
    answer = (_, response) => {
      response.writeHead(200).write("half", () => setTimeout(() => response.destroy(), 20));
    };
    await expect((await call()).text()).rejects.toThrow();
    await settled();
    expect(lines).toMatchObject([{ kind: "api-failed", status: 200 }]);
  });

  const stream = { "content-type": "text/event-stream; charset=utf-8" };
  const START = `event: run-started\ndata: {"message":"event: final-result"}\n\n`;
  const FINAL = `event: final-result\ndata: {"summary":"${"x".repeat(5_000)}"}\n\n`;
  const ERROR = `event: error\ndata: {"traceId":"${REFERENCE}"}\n\n`;

  it.each([
    ["with a last event that says so", START + ERROR, REFERENCE],
    ["with nothing after its start", START, null],
    ["with nothing at all", "", null],
    ["with a reference of another form", START + ERROR.replace(REFERENCE, PLATE), null],
  ])(
    "whose stream ends cleanly without a result makes one line: %s",
    async (_, text, reference) => {
      // In small pieces, because a name can arrive in two.
      answer = async (_, response) => {
        response.writeHead(200, stream);
        for (let at = 0; at < text.length; at += 7) {
          response.write(text.slice(at, at + 7));
          await new Promise((done) => setImmediate(done));
        }
        response.end();
      };
      expect(await (await call("assistant/stream")).text()).toBe(text);
      expect(lines).toMatchObject([
        { kind: "api-failed", place: "/api/v1/assistant/stream", status: 200, reference },
      ]);
      expect(lines).toHaveLength(1);
    },
  );

  it("whose stream has its result makes none", async () => {
    answer = (_, response) => void response.writeHead(200, stream).end(START + FINAL);
    expect(await (await call("assistant/stream")).text()).toBe(START + FINAL);
    expect(lines).toEqual([]);
  });

  it("whose stream is cut after its first part makes one line", async () => {
    answer = (_, response) => {
      response.writeHead(200, stream).write(START, () => setTimeout(() => response.destroy(), 20));
    };
    await expect((await call("assistant/stream")).text()).rejects.toThrow();
    await settled();
    expect(lines).toMatchObject([{ kind: "api-failed", status: 200, reference: null }]);
  });

  it("whose reader stops on purpose makes none", async () => {
    answer = (_, response) => void response.writeHead(200, stream).write(START);
    const reader = (await call("assistant/stream")).body!.getReader();
    await reader.read();
    await reader.cancel();
    await settled();
    expect(lines).toEqual([]);
  });

  it("with fast headers and a body that stays open too long makes one slow line", async () => {
    answer = (_, response) => {
      response.writeHead(200, stream).write(START);
      setTimeout(() => {
        pass(30_000);
        response.end(FINAL);
      }, 20);
    };
    await (await call("assistant/stream")).text();
    expect(lines).toMatchObject([{ kind: "api-slow", status: 200 }]);
    expect(lines).toHaveLength(1);
  });

  it("that fails and is cut keeps the reference that had arrived", async () => {
    answer = (_, response) => {
      const text = `{"title":"x","traceId":"${REFERENCE}","detail":"half`;
      response.writeHead(500).write(text, () => setTimeout(() => response.destroy(), 20));
    };
    await expect((await call()).text()).rejects.toThrow();
    await settled();
    expect(lines).toMatchObject([{ status: 500, reference: REFERENCE }]);
    expect(lines).toHaveLength(1);
  });

  it.each([
    ["finishes", (body: ReadableStreamDefaultController) => body.close()],
    ["leaves", (_: ReadableStreamDefaultController, person: AbortController) => person.abort()],
  ])("whose sender is slow, and then %s, makes none", async (_, finish) => {
    answer = (_, response) => void response.end("{}");
    const person = new AbortController();
    let body!: ReadableStreamDefaultController;
    const request = new Request("http://frontend.test/api/v1/vehicles/audit", {
      method: "POST",
      body: new ReadableStream({
        start(controller) {
          body = controller;
          controller.enqueue(new TextEncoder().encode("{"));
        },
      }),
      duplex: "half",
      signal: person.signal,
    } as RequestInit);
    const response = POST(request, {
      params: Promise.resolve({ path: ["v1", "vehicles", "audit"] }),
    });
    await settled();
    pass(12_000);
    finish(body, person);
    await (await response).text();
    await settled();
    expect(lines).toEqual([]);
  });

  it.each([
    ["vehicles/audit", 10_000],
    ["assistant/stream", 30_000],
    ["assistant/run", 30_000],
  ])("that is slow makes one line: %s", async (path, limit) => {
    answer = (_, response) => void response.end("{}");
    let response = await call(path);
    pass(limit - 1_000);
    await response.text();
    expect(lines).toEqual([]);
    vi.mocked(performance.now).mockRestore();
    response = await call(path);
    pass(limit);
    await response.text();
    expect(lines).toMatchObject([{ kind: "api-slow", place: `/api/v1/${path}`, status: 200 }]);
    expect(lines[0]!.ms).toBeGreaterThanOrEqual(limit);
  });

  it.each([
    ["at once", 0, []],
    ["after a long wait", 12_000, [{ kind: "api-slow", status: null }]],
  ])("that the person leaves %s", async (_, waited, expected) => {
    const person = new AbortController();
    answer = () => {
      pass(waited);
      person.abort();
    };
    await call("vehicles/audit", person.signal);
    expect(lines).toHaveLength(expected.length);
    expect(lines).toMatchObject(expected);
  });

  it("that the person leaves in the middle of the answer makes none", async () => {
    const person = new AbortController();
    answer = (_, response) => void response.writeHead(200).write("half");
    const response = await call("assistant/stream", person.signal);
    person.abort();
    await response.text().catch(() => {});
    await settled();
    expect(lines).toEqual([]);
  });
});

describe("an error on the server", () => {
  const request = { path: `/cases/${PLATE}`, method: "GET", headers: { referer: PLATE } };
  const context = (routePath: string) =>
    ({ routerKind: "App Router", routePath, routeType: "render" }) as never;

  it("makes one line, with the number that the page shows", async () => {
    const error = Object.assign(new Error(PLATE), { digest: "1234567" });
    await onRequestError(error, request, context("/about"));
    await onRequestError(error, request, context("/about"));
    expect(lines).toEqual([
      {
        event: "kerbscope-error",
        kind: "server-error",
        place: "/about",
        status: 500,
        ms: null,
        reference: "1234567",
        version: null,
      },
    ]);
  });

  it("is counted for each visitor, so one person cannot hide another's", async () => {
    const from = (address: string) => ({ ...request, headers: { "x-forwarded-for": address } });
    const error = (digest: number) => Object.assign(new Error(PLATE), { digest: String(digest) });
    for (let at = 0; at < 20; at++)
      await onRequestError(error(at), from("203.0.113.7"), context("/"));
    expect(lines).toHaveLength(5);
    await onRequestError(error(99), from("203.0.113.8"), context("/"));
    expect(lines).toHaveLength(6);
  });

  it("keeps nothing of an address or a number of another form", async () => {
    await onRequestError({ digest: PLATE }, request, context(`/cases/${PLATE}`));
    expect(lines).toMatchObject([{ place: "/_not-found", reference: null }]);
  });

  it("makes none for our own calls, which have their line already, or are reports", async () => {
    await onRequestError(new Error(PLATE), request, context("/api/[...path]/route"));
    await onRequestError(new Error(PLATE), request, context("/api/page-errors/route"));
    expect(lines).toEqual([]);
  });
});

describe("the reason why the API gave no answer", () => {
  const reasons = () => vi.mocked(console.error).mock.calls.length;

  beforeEach(() => {
    // Nothing answers there.
    server.close();
  });

  it("is printed once a minute, however often one visitor calls, and again in the next", async () => {
    for (let time = 0; time < 20; time++) expect((await call()).status).toBe(502);
    expect(reasons()).toBe(1);
    expect(lines).toHaveLength(1);
    const later = Date.now() + 60_000;
    vi.spyOn(Date, "now").mockReturnValue(later);
    await call();
    expect(reasons()).toBe(2);
    expect(lines).toHaveLength(2);
  });

  it("is still printed for a second visitor when the first has used up all 5 lines", async () => {
    const [first, second] = ["192.0.2.1", "192.0.2.2"];
    const visitor = visitorCode(new Headers({ "x-forwarded-for": first }));
    for (let status = 500; status < 505; status++)
      record(
        { kind: "server-error", place: "/", status, ms: null, reference: null },
        "server",
        visitor,
      );
    expect(lines).toHaveLength(5);
    await call(undefined, undefined, first);
    expect(reasons()).toBe(0);
    await call(undefined, undefined, second);
    expect(reasons()).toBe(1);
  });
});
