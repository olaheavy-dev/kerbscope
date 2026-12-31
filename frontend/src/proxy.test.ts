// @vitest-environment node
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";

import * as csp from "@/lib/csp";

import { config, proxy } from "./proxy";

vi.mock("@/lib/csp", async (original) => {
  const actual = await original<typeof csp>();
  return {
    ...actual,
    usesNonce: (pathname: string) => actual.usesNonce(pathname, ["/account"]),
  };
});

function policyOf(response: Response) {
  return response.headers.get("content-security-policy") ?? "";
}

describe("the proxy", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("sets the static policy on an ordinary page", () => {
    const response = proxy(new NextRequest("http://app.test/"));
    expect(policyOf(response)).toContain("script-src 'self' 'unsafe-inline'");
    expect(policyOf(response)).not.toContain("nonce-");
  });

  it("gives a nonce page a fresh nonce, in the response and in the request Next.js renders", () => {
    vi.stubEnv("SIGN_IN", "on");
    const first = proxy(new NextRequest("http://app.test/account"));
    const second = proxy(new NextRequest("http://app.test/account"));
    const nonce = policyOf(first).match(/'nonce-([^']+)'/)?.[1];
    expect(nonce).toBeTruthy();
    expect(policyOf(second)).not.toContain(nonce);
    // NextResponse.next({ request }) passes overridden request headers on this way.
    expect(first.headers.get("x-middleware-request-content-security-policy")).toBe(policyOf(first));
  });

  it("adds CSP_CONNECT_SRC's origins, read per request", () => {
    vi.stubEnv("CSP_CONNECT_SRC", "https://files.example.com");
    expect(policyOf(proxy(new NextRequest("http://app.test/")))).toContain(
      "connect-src 'self' https://files.example.com",
    );
  });

  describe("the account in the header", () => {
    beforeEach(() => vi.stubEnv("SITE_ORIGIN", "https://www.example.com"));
    const sent = (path: string, cookie = "") =>
      proxy(new NextRequest(`http://app.test${path}`, { headers: cookie ? { cookie } : {} }));
    const shownFor = (path: string) => {
      const address = sent(path).headers.get("x-middleware-rewrite");
      return address ? new URL(address).pathname : path;
    };

    it("changes no page, file or header while sign-in is off", () => {
      for (const path of ["/", "/about", "/chat", "/guides", "/icon.svg", "/health/live"]) {
        expect(shownFor(path)).toBe(path);
        expect([...sent(path, "a=b").headers.keys()].sort()).toEqual([
          "content-security-policy",
          "x-middleware-next",
        ]);
      }
    });

    it("shows a page's twin while sign-in is on, and leaves the rest as it is", () => {
      vi.stubEnv("SIGN_IN", "on");
      expect(shownFor("/")).toBe("/with-account");
      expect(shownFor("/chat")).toBe("/with-account");
      expect(shownFor("/guides/is-my-garage-bill-right")).toBe(
        "/with-account/guides/is-my-garage-bill-right",
      );
      for (const path of ["/icon.svg", "/licences.txt", "/health/live", "/sign-in", "/no-page"]) {
        expect(shownFor(path)).toBe(path);
        expect(sent(path).headers.get("cache-control")).toBeNull();
      }
    });

    it("lets a browser keep a page for Back, but not the page of a person who is signed in", () => {
      vi.stubEnv("SIGN_IN", "on");
      expect(sent("/").headers.get("cache-control")).toBe("private, no-cache");
      expect(sent("/", "a=b").headers.get("cache-control")).toBeNull();
    });

    it("has no twin at its own address while sign-in is off, and changes it no more while it is on", () => {
      const twins = ["/with-account", "/with-account/about"];
      for (const path of twins) expect(shownFor(path)).toBe("/_no-such-page");
      vi.stubEnv("SIGN_IN", "on");
      for (const path of twins) {
        expect(shownFor(path)).toBe(path);
        expect(sent(path).headers.get("cache-control")).toBe("private, no-cache");
      }
    });

    it("runs only the scripts of this response on each page that can show an account", () => {
      const nonceIn = (response: Response) => policyOf(response).match(/'nonce-([^']+)'/)?.[1];
      for (const path of ["/", "/about", "/chat"]) expect(nonceIn(sent(path))).toBeUndefined();
      vi.stubEnv("SIGN_IN", "on");
      for (const path of ["/", "/about", "/chat", "/with-account", "/with-account/guides"]) {
        const [first, second] = [sent(path), sent(path)];
        expect(nonceIn(first)).toBeTruthy();
        expect(nonceIn(second)).not.toBe(nonceIn(first));
        expect(policyOf(first)).not.toMatch(/script-src[^;]*unsafe-inline/);
        // Next.js reads it from the request.
        expect(first.headers.get("x-middleware-request-content-security-policy")).toBe(
          policyOf(first),
        );
      }
      for (const path of ["/no-page", "/icon.svg"]) expect(nonceIn(sent(path))).toBeUndefined();
    });

    it("keeps the nonce when the server sends the rewrite to itself, and only then", () => {
      vi.stubEnv("SIGN_IN", "on");
      const headers = { "content-security-policy": policyOf(sent("/about")) };
      const again = (path: string) =>
        policyOf(proxy(new NextRequest(`http://app.test${path}`, { headers })));
      expect(again("/with-account/about")).toBe(headers["content-security-policy"]);
      expect(again("/about")).not.toBe(headers["content-security-policy"]);
    });

    it("names the page's real address, also when its twin is asked for", () => {
      vi.stubEnv("SIGN_IN", "on");
      const real = (path: string) => sent(path).headers.get("link");
      const about = '<https://www.example.com/about>; rel="canonical"';
      expect([real("/about?from=a"), real("/with-account/about")]).toEqual([about, about]);
      for (const path of ["/", "/chat", "/with-account"])
        expect(real(path)).toBe('<https://www.example.com/>; rel="canonical"');
      expect(real("/icon.svg")).toBeNull();
    });

    it.each(["/sign-in", "/sign-in?to=%2Fguides", "/sign-in/finish?way=email"])(
      "says that %s is not there while sign-in is off",
      (path) => {
        expect(shownFor(path)).toBe("/_no-such-page");
        expect(policyOf(sent(path))).toBe(policyOf(sent("/a-page-that-does-not-exist")));
      },
    );
  });

  it.each(["/", "/courses/42", "/apiary", "/account"])("runs for the page %s", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
  });

  it.each(["/api", "/api/v1/me", "/_next/static/chunks/a.js", "/_next/image", "/favicon.ico"])(
    "skips %s, which isn't a page",
    (url) => {
      expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
    },
  );

  it("runs for prefetches, which must bring the page that a press then shows", () => {
    const headers = { "next-router-prefetch": "1" };
    expect(unstable_doesMiddlewareMatch({ config, url: "/", headers })).toBe(true);
  });

  // No code here has a server action, and Next.js prints the header's value when it cannot find one.
  it.each(["/", "/about", "/MK15CLI", "/api/v1/vehicles/audit", "/favicon.ico"])(
    "refuses a request for a server action at %s",
    (url) => {
      const headers = { "next-action": "MK15CLI" };
      expect(unstable_doesMiddlewareMatch({ config, url, headers })).toBe(true);
      expect(
        unstable_doesMiddlewareMatch({ config, url, headers: { ...headers, purpose: "prefetch" } }),
      ).toBe(true);
      expect(
        proxy(new NextRequest(`http://app.test${url}`, { method: "POST", headers })).status,
      ).toBe(404);
    },
  );
});
