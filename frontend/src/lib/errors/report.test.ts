import { ErrorBoundary } from "next/dist/client/components/error-boundary";
import { createElement } from "react";
import { render } from "@testing-library/react";

const PLATE = "MK15CLI";
const sent = vi.fn<typeof fetch>();

/** As a page that has just loaded: nothing is reported yet. */
async function load() {
  vi.resetModules();
  const added = vi.spyOn(window, "addEventListener");
  await import("@/instrumentation-client");
  const listeners = added.mock.calls.slice();
  added.mockRestore();
  return () => listeners.forEach(([name, listener]) => window.removeEventListener(name, listener));
}

let leave = () => {};
beforeEach(async () => {
  sent.mockReset().mockImplementation(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", sent);
  window.history.replaceState(null, "", "/pricing");
  leave = await load();
});
afterEach(() => {
  leave();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const breaks = (more: ErrorEventInit = {}) =>
  window.dispatchEvent(
    new ErrorEvent("error", {
      error: new Error(PLATE),
      message: PLATE,
      filename: `${location.origin}/_next/static/chunks/a.js`,
      ...more,
    }),
  );
const rejects = (reason: unknown) =>
  window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason }));
const bodies = () => sent.mock.calls.map(([, options]) => JSON.parse(String(options!.body)));

describe("what the browser reports", () => {
  it("reports an error with its kind and page only, and without cookies", () => {
    breaks();
    expect(sent).toHaveBeenCalledExactlyOnceWith("/api/page-errors", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"kind":"page-error","page":"/pricing"}',
      keepalive: true,
      credentials: "omit",
      priority: "low",
    });
  });

  it("reports a rejection that nobody handled", () => {
    rejects(new Error(PLATE));
    expect(bodies()).toEqual([{ kind: "unhandled-rejection", page: "/pricing" }]);
  });

  it("reports each kind once for each page", () => {
    for (let at = 0; at < 50; at++) {
      breaks();
      rejects(PLATE);
    }
    window.history.replaceState(null, "", "/about");
    breaks();
    expect(bodies()).toEqual([
      { kind: "page-error", page: "/pricing" },
      { kind: "unhandled-rejection", page: "/pricing" },
      { kind: "page-error", page: "/about" },
    ]);
  });

  it("never sends the address", () => {
    window.history.replaceState(null, "", `/cases/${PLATE}?reg=${PLATE}#${PLATE}`);
    breaks();
    expect(bodies()).toEqual([{ kind: "page-error", page: "/_not-found" }]);
  });

  it("leaves out what is not ours, and what is no error", () => {
    breaks({ filename: `chrome-extension://${PLATE}/a.js` });
    // A script of another origin, and the browser's notice about ResizeObserver, have no error.
    breaks({ error: null });
    rejects(new DOMException("The person left.", "AbortError"));
    // The server has written its line about these already.
    breaks({ error: Object.assign(new Error(PLATE), { digest: "1234567" }) });
    rejects(Object.assign(new Error(PLATE), { digest: "1234567" }));
    expect(sent).not.toHaveBeenCalled();
  });

  it.each([
    ["the call fails", () => Promise.reject(new TypeError("Failed to fetch"))],
    [
      "the browser refuses the call",
      () => {
        throw new TypeError("No.");
      },
    ],
  ])("stays silent when %s", async (_, answer) => {
    sent.mockImplementation(answer);
    const rejected = vi.fn();
    process.on("unhandledRejection", rejected);
    breaks();
    await new Promise((done) => setTimeout(done, 20));
    process.off("unhandledRejection", rejected);
    expect(rejected).not.toHaveBeenCalled();
    expect(sent).toHaveBeenCalledOnce();
  });
});

describe("an error that our error page catches", () => {
  it.each([
    ["in the browser", undefined, [{ kind: "page-error", page: "/pricing" }]],
    // It has the server's number, so the server has written its line already.
    ["on the server", "1234567", []],
  ])("is reported once: %s", async (_, digest, expected) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { default: ErrorPage } = await import("@/app/error");
    function Breaks(): never {
      throw Object.assign(new Error(PLATE), digest ? { digest } : {});
    }
    render(
      // Its type wants the children inside the first part, and our linter wants them here.
      createElement(ErrorBoundary, { errorComponent: ErrorPage } as never, createElement(Breaks)),
    );
    expect(bodies()).toEqual(expected);
  });
});
