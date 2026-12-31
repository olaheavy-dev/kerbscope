// @vitest-environment node
import { EventEmitter } from "node:events";
import { Writable } from "node:stream";

import { guardConsole, HIDDEN, safe } from "./console-lines";
import { plainPlate } from "./vehicles/plate";

const PLATE = "MK15CLI";
const HERE = /^ {4}at \/.+console-lines\.test\.ts:\d+:\d+$/m;

/** An error with other fields, as a library makes it. */
const fault = (fields: object, message = PLATE) =>
  Object.assign(new TypeError(message, { cause: new Error(PLATE) }), fields);

describe("a printed text", () => {
  it.each([
    ["✓ Ready in 81ms"],
    ["✓ Ready in 1.2s\n"],
    ["▲ Next.js 16.5.3"],
    ["- Local:         http://127.0.0.1:3000"],
    [""],
  ])("shows a start-up line: %j", (text) => {
    expect(safe([text])).toBe(text.trimEnd());
  });

  it.each<[string, unknown[]]>([
    ["any other words", [`Request body exceeded 1KB for /${PLATE}`]],
    ["a start-up line with more", [`✓ Ready in 81ms ${PLATE}`]],
    ["a start-up line and a new line", [`✓ Ready in 81ms\n${PLATE}`]],
    ["more than one part", ["✓ Ready in 81ms", PLATE]],
    ["bytes", [Buffer.from("✓ Ready in 81ms")]],
    ["an object", [{ input: `*${PLATE}` }]],
    ["a symbol", [Symbol(PLATE)]],
    ["an object with no parent", [Object.create(null)]],
  ])("hides %s", (_, parts) => {
    expect(safe(parts)).toBe(HIDDEN);
  });
});

describe("a printed error", () => {
  it("shows its kind, its code, its digest and where it happened, and nothing else", () => {
    const text = safe(["⨯", fault({ code: "ERR_INVALID_URL", digest: "123", input: `*${PLATE}` })]);
    expect(text.split("\n")[0]).toBe("TypeError ERR_INVALID_URL 123");
    expect(text).toMatch(HERE);
    expect(plainPlate(text)).not.toContain(PLATE);
  });

  it.each(["ECONNREFUSED", "UND_ERR_SOCKET", "UND_ERR_HEADERS_TIMEOUT"])(
    "shows the code of its cause: %s",
    (code) => {
      const cause = Object.assign(new Error(PLATE), { code });
      expect(safe([fault({ cause })]).split("\n")[0]).toBe(`TypeError ${code}`);
    },
  );

  it("shows the code when Next.js has wrapped the error once more, as for an answer that is cut", () => {
    const cause = fault({ cause: { code: "UND_ERR_SOCKET" } });
    expect(safe([fault({ cause })]).split("\n")[0]).toBe("TypeError UND_ERR_SOCKET");
  });

  it.each([
    { code: PLATE },
    { digest: PLATE },
    { code: `ERR_${PLATE}` },
    { code: `UND_ERR_${PLATE}` },
    { code: 15, digest: 15 },
    { cause: { code: PLATE } },
    { cause: { cause: { code: PLATE } } },
    { cause: null },
  ])("leaves out a code or a digest of another form: %j", (fields) => {
    expect(safe([fault(fields)]).split("\n")[0]).toBe("TypeError");
  });

  it.each([
    `/a\n    at ${PLATE}`,
    `/a\n    at ${PLATE} (${process.cwd()}/package.json:1:1)`,
    `/a\n    at ${process.cwd()}/${PLATE}:1:1`,
    `/a\n    at ${process.cwd()}/../${PLATE}:1:1`,
    `/a\n    at node:${PLATE}:1:1`,
  ])("is not fooled by a message that looks like a place: %j", (message) => {
    expect(plainPlate(safe([fault({}, message)]))).not.toContain(PLATE);
  });

  const throws = () => {
    throw new Error(PLATE);
  };
  it.each<[string, () => unknown]>([
    ["a getter that throws", () => Object.defineProperty(new Error(), "code", { get: throws })],
    [
      "a cause with a getter that throws",
      () =>
        fault({
          cause: {
            get code() {
              return throws();
            },
          },
        }),
    ],
    ["a stack that throws", () => Object.defineProperty(new Error(), "stack", { get: throws })],
    ["a stack that is an object", () => fault({ stack: { toString: throws } })],
    ["no constructor", () => fault({ constructor: null })],
    ["a proxy that throws", () => new Proxy(new Error(), { getPrototypeOf: throws })],
  ])("never throws: %s", (_, make) => {
    expect(safe([make()])).toBe(HIDDEN);
  });

  it("says that our own time limit was over, and not only that it was a DOMException", () => {
    const error = new DOMException("GET /cars/MK15CLI took too long", "TimeoutError");
    expect(safe([error]).split("\n")[0]).toBe("TimeoutError");
    expect(safe([new DOMException("x", "MK15CLI")]).split("\n")[0]).toBe("");
  });

  it("with no stack still shows its kind", () => {
    expect(safe([fault({ stack: undefined })])).toBe("TypeError");
  });

  it("does not call itself", () => {
    let calls = 0;
    const error: Error = Object.defineProperty(new Error(), "code", {
      get: () => {
        calls += 1;
        return safe([error]);
      },
    });
    expect(safe([error])).toMatch(/^Error\n/);
    expect(calls).toBe(1);
  });
});

it.each<[string, () => unknown]>([
  ["a text", () => "a-".repeat(32_768)],
  ["an error", () => new Error("a-".repeat(32_768))],
  ["an error with many lines", () => new Error("\n    at a (".repeat(6_000))],
])("%s of 64 KB takes under 50 ms", (_, make) => {
  const part = make();
  const start = performance.now();
  safe([part]);
  expect(performance.now() - start).toBeLessThan(50);
});

/** A stream of the server, with no more than the guard uses. */
const stream = () =>
  Object.assign(new EventEmitter(), {
    write: vi.fn<(...parts: unknown[]) => boolean>(() => true),
  });

it("guards the console, both streams, and Node's own warnings", () => {
  const [stdout, stderr, target] = [stream(), stream(), {} as Console];
  const [out, err] = [stdout.write, stderr.write];
  const server = Object.assign(new EventEmitter(), { stdout, stderr });
  const nodesOwn = vi.fn();
  server.on("warning", nodesOwn);
  guardConsole(server as unknown as NodeJS.Process, target);
  const done = vi.fn();

  target.log(PLATE);
  target.error(PLATE);
  expect(stdout.write(PLATE, "utf8", done)).toBe(true);
  server.emit("warning", fault({}));

  expect(out.mock.calls.map(([text, encoding]) => [text, encoding])).toEqual([
    [`${HIDDEN}\n`, undefined],
    [`${HIDDEN}\n`, "utf8"],
  ]);
  // The caller's own callback still hears how its write went.
  (out.mock.calls[1]![2] as (error: null) => void)(null);
  expect(done).toHaveBeenCalledWith(null);
  expect(err.mock.calls[0]![0]).toBe(`${HIDDEN}\n`);
  expect(err.mock.calls[1]![0]).toMatch(HERE);
  expect(nodesOwn).not.toHaveBeenCalled();
});

it("gives no error when nobody reads the log, whoever writes to it", async () => {
  // As a closed pipe does: the error comes after the write, and without a listener Next.js logs it without end.
  const closed = () =>
    new Writable({
      write: (_part, _encoding, done) => void setImmediate(done, new Error("EPIPE")),
    });
  const [stdout, stderr, target] = [closed(), closed(), {} as Console];
  const server = Object.assign(new EventEmitter(), { stdout, stderr });
  guardConsole(server as unknown as NodeJS.Process, target);
  const unheard = vi.fn();
  process.on("uncaughtException", unheard);
  try {
    for (const write of [
      () => target.log(PLATE),
      () => target.error(PLATE),
      () => void stdout.write(PLATE),
      () => void stderr.write(PLATE),
    ]) {
      write();
      await new Promise((done) => setTimeout(done, 20));
    }
  } finally {
    process.off("uncaughtException", unheard);
  }
  expect(unheard).not.toHaveBeenCalled();
});
