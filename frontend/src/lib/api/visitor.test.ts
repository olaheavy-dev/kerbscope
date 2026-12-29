// @vitest-environment node
import { POST } from "@/app/api/[...path]/route";

const HEADER = "x-kerbscope-visitor";
const sent = vi.fn<typeof fetch>();

beforeEach(() => {
  sent.mockReset().mockImplementation(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", sent);
  vi.stubEnv("API_BASE_URL", "http://api.test");
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** What the API gets for a car check with these headers. */
async function received(headers: Record<string, string>, post = POST): Promise<Headers> {
  const request = new Request("http://frontend.test/api/v1/vehicles/audit", {
    method: "POST",
    headers,
    body: "{}",
  });
  await post(request, { params: Promise.resolve({ path: ["v1", "vehicles", "audit"] }) });
  return new Headers(sent.mock.lastCall![1]!.headers);
}

const codeFor = async (forwardedFor: string) =>
  (await received({ "x-forwarded-for": forwardedFor })).get(HEADER);

describe("the visitor's code", () => {
  it("goes to the API in place of the address", async () => {
    const headers = await received({ "x-forwarded-for": "203.0.113.7" });

    expect(headers.get(HEADER)).toMatch(/^[0-9a-f]{64}$/);
    expect(headers.get("x-forwarded-for")).toBeNull();
    expect(JSON.stringify([...headers])).not.toContain("203.0.113.7");
  });

  // The proxy in front adds the address it saw at the end. A visitor can write anything before it.
  it("is made from the last address only", async () => {
    const code = await codeFor("203.0.113.7");

    expect(await codeFor("198.51.100.1, 203.0.113.7")).toBe(code);
    expect(await codeFor("10.0.0.1,198.51.100.2 ,  203.0.113.7 ")).toBe(code);
    expect(await codeFor("203.0.113.7, 198.51.100.1")).not.toBe(code);
  });

  it("is one for a whole /64 of IPv6, however it is written", async () => {
    const code = await codeFor("2001:db8:1:2::1");

    for (const same of [
      "2001:db8:1:2:ffff:ffff:ffff:ffff",
      "2001:0DB8:0001:0002:0000:0000:0000:0009",
      "2001:db8:1:2::192.0.2.1",
    ]) {
      expect(await codeFor(same), same).toBe(code);
    }
    for (const other of ["2001:db8:1:3::1", "2001:db8::1", "::1"]) {
      expect(await codeFor(other), other).not.toBe(code);
    }
  });

  it("is the IPv4 one for an IPv4 address written as IPv6", async () => {
    const code = await codeFor("203.0.113.7");

    for (const same of ["::ffff:203.0.113.7", "::FFFF:cb00:7107", "0:0:0:0:0:ffff:cb00:7107"]) {
      expect(await codeFor(same), same).toBe(code);
    }
    expect(await codeFor("::ffff:203.0.113.8")).not.toBe(code);
  });

  it.each(["", "unknown", "203.0.113", "203.0.113.7:5000", "203.0.113.7, ", "[2001:db8::1]"])(
    "is not sent when the last address is %j, so that visitor shares one limit",
    async (forwardedFor) => {
      expect(await codeFor(forwardedFor)).toBeNull();
    },
  );

  it("is not sent without an address", async () => {
    expect((await received({})).get(HEADER)).toBeNull();
  });

  it("is never the one that a browser sends", async () => {
    const forged = "f".repeat(64);

    expect((await received({ [HEADER]: forged })).get(HEADER)).toBeNull();
    expect(
      (await received({ [HEADER]: forged, "x-forwarded-for": "203.0.113.7" })).get(HEADER),
    ).toBe(await codeFor("203.0.113.7"));
  });

  // The key is made in memory when the server starts, so nobody can work out an address from a code.
  it("changes when the server starts again", async () => {
    const code = await codeFor("203.0.113.7");
    vi.resetModules();
    const restarted = await import("@/app/api/[...path]/route");

    const headers = await received({ "x-forwarded-for": "203.0.113.7" }, restarted.POST);

    expect(headers.get(HEADER)).not.toBe(code);
  });

  it("is written nowhere, and nor is the address", async () => {
    const written = (["log", "info", "warn", "error", "debug", "trace"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => {}),
    );

    await codeFor("203.0.113.7");
    await codeFor("not an address 203.0.113.7");

    for (const write of written) expect(write).not.toHaveBeenCalled();
  });
});
