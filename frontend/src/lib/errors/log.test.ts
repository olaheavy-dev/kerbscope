// @vitest-environment node
import { safe } from "../console-lines";
import { type Entry, forgetForTests, lineOf, record } from "./log";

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
