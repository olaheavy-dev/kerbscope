// @vitest-environment node
import { forgetForTests } from "@/lib/errors/log";

import { POST } from "./route";

const PLATE = "MK15CLI";
const GOOD = { kind: "page-error", page: "/pricing" };

let printed: string;
beforeEach(() => {
  forgetForTests();
  printed = "";
  for (const stream of [process.stdout, process.stderr])
    vi.spyOn(stream, "write").mockImplementation((text) => {
      printed += String(text);
      return true;
    });
  for (const method of ["log", "warn", "error"] as const)
    vi.spyOn(console, method).mockImplementation((...parts) => {
      printed += parts.join(" ");
    });
});
afterEach(() => vi.restoreAllMocks());

const send = (body: BodyInit, headers: Record<string, string> = {}, query = "") =>
  POST(
    new Request(`http://frontend.test/api/page-errors${query}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body,
      duplex: "half",
    } as RequestInit),
  );

describe("a browser's report", () => {
  it.each(["page-error", "unhandled-rejection"])("makes one line: %s", async (kind) => {
    const answer = await send(JSON.stringify({ kind, page: "/pricing" }));
    expect(answer.status).toBe(204);
    expect(answer.headers.get("cache-control")).toBe("no-store");
    expect(printed).toBe(
      `{"event":"kerbscope-error","kind":"${kind}","place":"/pricing","status":null,"ms":null,"reference":null,"version":null}\n`,
    );
  });

  it("puts nothing else that a browser sends into the log", async () => {
    const more = Object.fromEntries(
      ["message", "stack", "status", "ms", "reference", "version", "event", "url", PLATE].map(
        (name) => [name, PLATE],
      ),
    );
    const answer = await send(
      JSON.stringify({ ...more, ...GOOD }),
      {
        "user-agent": PLATE,
        referer: `http://x.test/${PLATE}`,
        cookie: `a=${PLATE}`,
        "x-forwarded-for": "203.0.113.7",
        "x-kerbscope-visitor": PLATE,
      },
      `?reg=${PLATE}`,
    );
    expect(answer.status).toBe(204);
    expect(printed).toContain('"place":"/pricing"');
    expect(printed).not.toMatch(/MK15|203\.0/);
  });

  it.each([
    ["words", PLATE],
    ["no object", "null"],
    ["a list", JSON.stringify([GOOD])],
    ["a kind of ours that a browser cannot know", JSON.stringify({ ...GOOD, kind: "api-failed" })],
    ["another kind", JSON.stringify({ ...GOOD, kind: PLATE })],
    ["another page", JSON.stringify({ ...GOOD, page: `/cases/${PLATE}` })],
    ["a call as the page", JSON.stringify({ ...GOOD, page: "/api/v1/vehicles/audit" })],
    ["a page that is a list", JSON.stringify({ ...GOOD, page: ["/pricing"] })],
    ["no page", JSON.stringify({ kind: "page-error" })],
  ])("is refused, with nothing written: %s", async (_, body) => {
    const answer = await send(body);
    expect(answer.status).toBe(400);
    expect(await answer.text()).toBe("");
    expect(printed).toBe("");
  });

  it("is refused when it is large, also when it does not say so", async () => {
    const large = JSON.stringify({ ...GOOD, message: "x".repeat(256) });
    expect((await send(large)).status).toBe(413);
    let sent = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1;
        controller.enqueue(new Uint8Array(100).fill(32));
      },
    });
    expect((await send(endless)).status).toBe(413);
    expect(sent).toBeLessThan(10);
    expect(printed).toBe("");
  });

  it("is refused from another website, and as anything but JSON", async () => {
    const body = JSON.stringify(GOOD);
    for (const site of ["cross-site", "same-site", "none"])
      expect((await send(body, { "sec-fetch-site": site })).status).toBe(403);
    // The types that another website can send without asking first.
    for (const type of ["text/plain", "application/x-www-form-urlencoded"])
      expect((await send(body, { "content-type": type })).status).toBe(415);
    expect(printed).toBe("");
    expect((await send(body, { "sec-fetch-site": "same-origin" })).status).toBe(204);
  });

  it("is counted by the visitor's address, and a made-up one before it does not help", async () => {
    const kinds = ["page-error", "unhandled-rejection"];
    const pages = ["/", "/about", "/pricing", "/privacy"];
    for (const kind of kinds)
      for (const page of pages)
        await send(JSON.stringify({ kind, page }), {
          "x-forwarded-for": `198.51.100.${pages.indexOf(page)}, 203.0.113.7`,
        });
    expect(printed.trim().split("\n")).toHaveLength(5);
  });
});
