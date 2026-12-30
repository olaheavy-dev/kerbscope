// @vitest-environment node
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import { readFileSync } from "node:fs";
import type { MockInstance } from "vitest";
import { forward, MOST_BODY_BYTES, TIMEOUT_MS } from "./proxy";

type Seen = { method: string; url: string; headers: IncomingMessage["headers"]; body: string };

// A real HTTP server standing in for the backend: it records what reached it and answers as told.
let server: Server;
let baseUrl: string;
let seen: Seen[];
let answer: (
  respond: (status: number, headers: Record<string, string>, body?: string) => void,
  response: ServerResponse,
) => void;

beforeAll(async () => {
  server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += chunk));
    request.on("end", () => {
      seen.push({ method: request.method!, url: request.url!, headers: request.headers, body });
      answer((status, headers, text) => response.writeHead(status, headers).end(text), response);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.closeAllConnections(); // the slow-backend test leaves one open
  return new Promise<void>((resolve) => server.close(() => resolve()));
});

let log: MockInstance<typeof console.error>;
beforeEach(() => {
  log = vi.spyOn(console, "error").mockImplementation(() => {});
  seen = [];
  answer = (respond) => respond(200, { "content-type": "application/json" }, '{"id":"u_1"}');
});

afterEach(() => log.mockRestore());

function call(path: string[], init?: RequestInit, credentials: Record<string, string> = {}) {
  const query = init?.method === "POST" ? "" : "?after=abc&limit=2";
  return forward(new Request(`http://frontend.test/api/${path.join("/")}${query}`, init), path, {
    baseUrl,
    credentials,
  });
}

describe("the API proxy", () => {
  it("forwards the path, without any query, and returns the backend's answer", async () => {
    const response = await call(["v1", "me"]);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: "u_1" });
    expect(seen[0]).toMatchObject({ method: "GET", url: "/v1/me" });
  });

  it("keeps the base URL's own path", async () => {
    await forward(new Request("http://frontend.test/api/v1/me"), ["v1", "me"], {
      baseUrl: `${baseUrl}/backend`,
      credentials: {},
    });
    expect(seen[0]!.url).toBe("/backend/v1/me");
  });

  it("streams a request body through", async () => {
    const response = await call(["v1", "notes"], {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "hello" }),
    });
    expect(response.status).toBe(200);
    expect(seen[0]).toMatchObject({ method: "POST", body: '{"text":"hello"}' });
    expect(seen[0]!.headers["content-type"]).toBe("application/json");
  });

  it("attaches the server's credentials and never the browser's", async () => {
    await call(
      ["v1", "me"],
      {
        headers: {
          cookie: "session=frontend-secret",
          authorization: "Bearer from-the-browser",
          "x-dev-user": "someone-else",
          "x-request-id": "req-1",
        },
      },
      { authorization: "Bearer from-the-server" },
    );
    const headers = seen[0]!.headers;
    expect(headers.authorization).toBe("Bearer from-the-server");
    expect(headers.cookie).toBeUndefined();
    expect(headers["x-dev-user"]).toBeUndefined();
    expect(headers["x-request-id"]).toBe("req-1");
  });

  it("passes the backend's errors on as they are", async () => {
    answer = (respond) =>
      respond(
        401,
        { "content-type": "application/problem+json", "www-authenticate": "Bearer" },
        '{"status":401}',
      );
    const response = await call(["v1", "me"]);
    expect(response.status).toBe(401);
    expect(response.headers.get("content-type")).toBe("application/problem+json");
    expect(response.headers.get("www-authenticate")).toBe("Bearer");
  });

  it("drops the backend's cookies and hop-by-hop headers", async () => {
    answer = (respond) =>
      respond(200, { "set-cookie": "backend=1", connection: "keep-alive", "x-request-id": "r" });
    const response = await call(["v1", "me"]);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("connection")).toBeNull();
    expect(response.headers.get("x-request-id")).toBe("r");
  });

  it("hands a redirect back instead of following it", async () => {
    answer = (respond) => respond(307, { location: "https://elsewhere.example/" });
    const response = await call(["v1", "me"]);
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("https://elsewhere.example/");
    expect(seen).toHaveLength(1);
  });

  it.each([[[".."]], [["v1", "..", "admin"]], [["v1", "a/b"]], [["v1", "a\\b"]], [[]]])(
    "refuses a path that could leave the API's base: %j",
    async (path) => {
      const response = await forward(new Request("http://frontend.test/api/x"), path, {
        baseUrl,
        credentials: {},
      });
      expect(response.status).toBe(404);
      expect(seen).toHaveLength(0);
    },
  );

  it("encodes each segment, so one can't add a query or fragment", async () => {
    await forward(new Request("http://frontend.test/api/x"), ["v1", "a?b#c"], {
      baseUrl,
      credentials: {},
    });
    expect(seen[0]!.url).toBe("/v1/a%3Fb%23c");
  });

  it("answers 503 when no backend is configured", async () => {
    const response = await forward(new Request("http://frontend.test/api/v1/me"), ["v1", "me"], {
      baseUrl: undefined,
      credentials: {},
    });
    expect(response.status).toBe(503);
    expect(response.headers.get("content-type")).toBe("application/problem+json");
  });

  it("answers 502 when the backend can't be reached", async () => {
    // A port that was free a moment ago. fetch itself refuses port 1, which gives another reason.
    const gone = createServer();
    await new Promise<void>((resolve) => gone.listen(0, "127.0.0.1", resolve));
    const { port } = gone.address() as AddressInfo;
    await new Promise((resolve) => gone.close(resolve));
    const response = await forward(new Request("http://frontend.test/api/v1/me"), ["v1", "me"], {
      baseUrl: `http://127.0.0.1:${port}`,
      credentials: {},
    });
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ status: 502, title: "Bad Gateway" });
    expect(log.mock.calls).toEqual([
      [expect.objectContaining({ cause: expect.objectContaining({ code: "ECONNREFUSED" }) })],
    ]);
  });

  it("answers 504 when the backend is too slow", async () => {
    answer = () => {}; // never answers
    const response = await forward(new Request("http://frontend.test/api/v1/me"), ["v1", "me"], {
      baseUrl,
      credentials: {},
      timeoutMs: 50,
    });
    expect(response.status).toBe(504);
    expect(log.mock.calls).toEqual([[expect.objectContaining({ name: "TimeoutError" })]]);
  });

  it("logs nothing when the person leaves before the answer", async () => {
    const person = new AbortController();
    answer = () => person.abort();
    await call(["v1", "me"], { signal: person.signal });
    expect(seen).toHaveLength(1);
    expect(log).not.toHaveBeenCalled();
  });

  it("waits longer than the longest assistant run the backend allows", () => {
    const options = readFileSync(
      "../backend/src/Kerbscope.Agents/Harness/AgentHarnessOptions.cs",
      "utf8",
    );
    const seconds = Number(/MaximumRunDurationSeconds is < \d+ or > (\d+)/.exec(options)?.[1]);
    expect(seconds).toBeGreaterThan(0);
    expect(TIMEOUT_MS).toBeGreaterThan(seconds * 1000);
  });
});

const LIMIT_MS = 100;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A call with a short time limit, and the signal that would stop it. */
async function limited(init?: RequestInit, base = baseUrl) {
  let signal: AbortSignal | undefined;
  const response = await forward(
    new Request("http://frontend.test/api/v1/me", init),
    ["v1", "me"],
    {
      baseUrl: base,
      credentials: {},
      timeoutMs: LIMIT_MS,
      fetch: (target, options) => {
        signal = options!.signal!;
        return fetch(target, options);
      },
    },
  );
  return { response, signal: signal! };
}

/** Sends the start of an answer, and leaves the rest to the test. */
function startAnswer() {
  let backend: ServerResponse | undefined;
  answer = (_, response) => {
    backend = response;
    response.writeHead(200).write("start");
  };
  return () => backend!;
}

describe("the time limit of a call", () => {
  // A timer that goes on keeps the call in memory until its end (#388).
  it.each<[string, () => Promise<AbortSignal>]>([
    [
      "arrived in full",
      async () => {
        const { response, signal } = await limited();
        await response.text();
        return signal;
      },
    ],
    [
      "came with no body",
      async () => {
        answer = (respond) => respond(204, {});
        return (await limited()).signal;
      },
    ],
    ["never came", async () => (await limited(undefined, "http://127.0.0.1:1")).signal],
    [
      "broke off",
      async () => {
        const backend = startAnswer();
        const { response, signal } = await limited();
        backend().destroy();
        await expect(response.text()).rejects.toThrow();
        return signal;
      },
    ],
    [
      "is not wanted any more",
      async () => {
        startAnswer();
        const { response, signal } = await limited();
        await response.body!.cancel();
        return signal;
      },
    ],
  ])("ends when the answer %s", async (_, finish) => {
    const signal = await finish();
    await wait(2 * LIMIT_MS);
    expect(signal.aborted).toBe(false);
  });

  it("ends when the person leaves, and so does the call to the backend", async () => {
    const start = vi.spyOn(globalThis, "setTimeout");
    const stop = vi.spyOn(globalThis, "clearTimeout");
    try {
      const backend = startAnswer();
      const person = new AbortController();
      const { response } = await limited({ signal: person.signal });
      const closed = new Promise((resolve) => backend().once("close", resolve));

      person.abort();

      await expect(response.text()).rejects.toThrow();
      await closed;
      const timer = start.mock.results[start.mock.calls.findIndex(([, ms]) => ms === LIMIT_MS)];
      expect(timer).toBeDefined();
      expect(stop).toHaveBeenCalledWith(timer!.value);
    } finally {
      start.mockRestore();
      stop.mockRestore();
    }
  });

  it("stops an answer that has started and takes too long", async () => {
    const backend = startAnswer();
    const { response } = await limited();
    const closed = new Promise((resolve) => backend().once("close", resolve));
    expect(response.status).toBe(200);
    await expect(response.text()).rejects.toMatchObject({ name: "TimeoutError" });
    await closed;
  });
});

describe("a large call", () => {
  const send = (bytes: number, hasLength: boolean) =>
    call(["v1", "notes"], {
      method: "POST",
      headers: hasLength ? { "content-length": String(bytes) } : {},
      body: "x".repeat(bytes),
    });

  it.each([true, false])("gets 413 (it gives its length: %s)", async (hasLength) => {
    const response = await send(MOST_BODY_BYTES + 1, hasLength);
    expect(response.status).toBe(413);
    // No words: the page would show them, and it has its own.
    expect(await response.text()).toBe("");
    expect(log).not.toHaveBeenCalled();
    expect(seen).toHaveLength(0);
  });

  it("goes through at the limit", async () => {
    expect((await send(MOST_BODY_BYTES, false)).status).toBe(200);
    expect(seen[0]!.body).toHaveLength(MOST_BODY_BYTES);
  });

  it("has the same limit as the backend's largest", () => {
    const limits = readFileSync("../backend/src/Kerbscope.Api/BodyLimits.cs", "utf8");
    const kilobytes = [...limits.matchAll(/const int \w+ = (\d+) \* 1024;/g)].map(([, kb]) =>
      Number(kb),
    );
    expect(kilobytes).toHaveLength(4);
    expect(MOST_BODY_BYTES).toBe(Math.max(...kilobytes) * 1024);
  });
});
