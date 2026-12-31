// @vitest-environment node
import { Writable } from "node:stream";

import { safe } from "../console-lines";
import { type Entry, forgetForTests, lineOf, record, recordReason } from "./log";

const PLATE = "MK15CLI";
const REFERENCE = "4bf92f3577b34da6a3ce929d0e0e4736";
const entry = (more: Partial<Entry> = {}): Entry => ({
  kind: "api-failed",
  place: "/api/v1/vehicles/audit",
  status: 500,
  ms: 812,
  reference: REFERENCE,
  ...more,
});

let lines: string[];
beforeEach(() => {
  vi.useFakeTimers();
  forgetForTests();
  lines = [];
  vi.spyOn(process.stdout, "write").mockImplementation((text) => lines.push(String(text)) > 0);
  vi.stubEnv("GIT_COMMIT", "1c6f7bc7");
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

const numbered = (count: number) => count.toString(16).padStart(32, "0");
const fill = (from: "browser" | "server", count: number, visitor?: string) => {
  for (let at = 0; at < count; at++)
    record(entry({ reference: numbered(at) }), from, visitor ?? `visitor-${at}`);
};

describe("the line about an error", () => {
  it("has a fixed shape, and our version", () => {
    record(entry(), "server", "a");
    expect(lines).toEqual([
      `{"event":"kerbscope-error","kind":"api-failed","place":"/api/v1/vehicles/audit","status":500,"ms":812,"reference":"${REFERENCE}","version":"1c6f7bc7"}\n`,
    ]);
    // The guard on the console prints it as it is.
    expect(safe([lines[0]])).toBe(lines[0]!.trimEnd());
  });

  it.each([
    { kind: PLATE },
    { place: `/cases/${PLATE}` },
    { place: "__proto__" },
    { status: PLATE },
    { status: 9_999 },
    { ms: PLATE },
    { ms: -1 },
    { ms: 1.5 },
    { reference: PLATE },
    { reference: `${REFERENCE}\n${PLATE}` },
  ])("is not written with another value: %j", (wrong) => {
    record({ ...entry(), ...wrong } as Entry, "server", "a");
    expect(lines).toEqual([]);
  });

  it("drops every field that it does not know, and a version that is no commit", () => {
    vi.stubEnv("GIT_COMMIT", PLATE);
    const more = { ...entry(), message: PLATE, stack: PLATE, version: PLATE };
    record(more, "server", "a");
    expect(lines).toHaveLength(1);
    expect(lines[0]).not.toContain(PLATE);
    expect(safe([JSON.stringify({ event: "kerbscope-error", ...more })])).not.toContain(PLATE);
  });

  it("is read back only from a whole line", () => {
    const line = lineOf(entry())!;
    for (const text of [`${line}${PLATE}`, `${PLATE}${line}`, `${line}\n${line}`]) {
      expect(safe([text])).not.toContain("kerbscope-error");
    }
  });

  it("never throws, also when the console is broken", () => {
    vi.mocked(process.stdout.write).mockImplementation(() => {
      throw new Error(PLATE);
    });
    expect(() => record(entry(), "server", "a")).not.toThrow();
  });
});

describe("a log that nobody reads", () => {
  it("gives no error, now or later, and leaves nothing behind", async () => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    // As a closed pipe does: the error comes after the write, and without a listener it ends the process or loops.
    const closed = new Writable({
      write: (_part, _encoding, done) => void setImmediate(done, new Error("EPIPE")),
    });
    vi.spyOn(process, "stdout", "get").mockReturnValue(closed as never);
    const unheard = vi.fn();
    process.on("uncaughtException", unheard);
    try {
      record(entry(), "server", "one");
      await new Promise((done) => setTimeout(done, 20));
      record(entry({ reference: null }), "server", "one");
      await new Promise((done) => setTimeout(done, 20));
    } finally {
      process.off("uncaughtException", unheard);
    }
    expect(unheard).not.toHaveBeenCalled();
    expect(closed.listenerCount("error")).toBeLessThan(2);
  });
});

describe("the limits in one minute", () => {
  it("writes the same line once, whoever sent it, and again a minute later", () => {
    const same = entry({ reference: null, status: 502 });
    record(same, "server", "a");
    // Another time taken does not make it another error.
    record({ ...same, ms: 3 }, "server", "b");
    expect(lines).toHaveLength(1);
    vi.advanceTimersByTime(60_000);
    record(same, "server", "a");
    expect(lines).toHaveLength(2);
  });

  it("takes 5 lines from one visitor, and still some from another", () => {
    fill("server", 20, "one");
    expect(lines).toHaveLength(5);
    record(entry(), "server", "two");
    expect(lines).toHaveLength(6);
  });

  it("keeps a visitor's reports apart from the faults that the server sees for them", () => {
    fill("browser", 20, "one");
    expect(lines).toHaveLength(5);
    record(entry(), "server", "one");
    expect(lines).toHaveLength(6);
    fill("server", 20, "one");
    expect(lines).toHaveLength(10);
  });

  it("counts visitors without a code as one", () => {
    for (let at = 0; at < 20; at++) record(entry({ reference: numbered(at) }), "server");
    expect(lines).toHaveLength(5);
  });

  it("takes 30 from all browsers, and the server's own lines still have room", () => {
    fill("browser", 100);
    expect(lines).toHaveLength(30);
    fill("server", 100);
    expect(lines).toHaveLength(60);
    vi.advanceTimersByTime(60_000);
    fill("browser", 100);
    expect(lines).toHaveLength(90);
  });
});

describe("the reason for an error", () => {
  // With no places, which would be the lines of this file and differ from call to call.
  const coded = (code: string) => Object.assign(new TypeError(PLATE), { code, stack: undefined });
  let printed: unknown[];
  beforeEach(() => {
    printed = [];
    vi.spyOn(console, "error").mockImplementation((error) => printed.push(error));
  });

  it("is printed once a minute for each kind, and not for each message", () => {
    recordReason(coded("ECONNREFUSED"), "a");
    recordReason(coded("ECONNREFUSED"), "b");
    recordReason(coded("ENOTFOUND"), "a");
    expect(printed).toHaveLength(2);
    vi.advanceTimersByTime(60_000);
    recordReason(coded("ECONNREFUSED"), "a");
    expect(printed).toHaveLength(3);
  });

  it("counts with the server's own lines: 5 for one visitor and 30 in all", () => {
    /** A new code each time: EAA, EAB and so on. */
    const code = (at: number) =>
      `E${String.fromCharCode(65 + Math.floor(at / 26))}${String.fromCharCode(65 + (at % 26))}`;
    for (let at = 0; at < 40; at++) recordReason(coded(code(at)), "one");
    expect(printed).toHaveLength(5);
    for (let at = 40; at < 80; at++) recordReason(coded(code(at)), `visitor-${at}`);
    expect(printed).toHaveLength(30);
    record(entry(), "server", "another");
    expect(lines).toEqual([]);
  });

  it("never throws", () => {
    vi.mocked(console.error).mockImplementation(() => {
      throw new Error(PLATE);
    });
    expect(() => recordReason(coded("ECONNREFUSED"), "a")).not.toThrow();
  });
});
