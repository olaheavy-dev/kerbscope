// @vitest-environment node
import { AsyncLocalStorage } from "node:async_hooks";
import { createPublicKey, verify } from "node:crypto";

import { startNeon } from "../../../stand-in-neon";
import { POST as askEmail } from "@/app/api/auth/email/route";
import { POST as askAccount } from "@/app/api/auth/account/route";
import { POST as askGoogle } from "@/app/api/auth/google/route";
import { POST as askSignOut } from "@/app/api/auth/sign-out/route";
import { GET as finish } from "@/app/sign-in/finish/route";
import { backendCredentials } from "@/lib/auth";
import { forgetForTests as forgetErrors } from "@/lib/errors/log";

import { forgetForTests as forgetEmails } from "./emailLimits";
import { accountCode, signedInEmail } from "./neon";
import {
  forgetForTests as forgetTries,
  MOST_OPEN,
  MOST_OPEN_EACH,
  openCalls,
  SignInUnavailable,
  TooManyTries,
} from "./neonCalls";
import { forgetForTests as forgetTokens } from "./tokens";

// The real package and our own routes, against the stand-in for Neon. Each `Browser` has its own cookies, as Next.js
// gives them to one request, also when two requests run at once.

const SITE = "https://www.example.com";
const request = vi.hoisted(() => ({ store: undefined as unknown }));
const jars = new AsyncLocalStorage<{
  cookies: Map<string, string>;
  headers: Headers;
  lives: { challenge?: number };
}>();
request.store = jars;

// Outside Next.js there is no request to wait for.
vi.mock("next/server", async (original) => ({ ...(await original()), connection: async () => {} }));

vi.mock("next/headers", () => {
  const now = () => (request.store as typeof jars).getStore()!;
  return {
    cookies: async () => {
      const { cookies } = now();
      return {
        get: (name: string) =>
          cookies.has(name) ? { name, value: cookies.get(name)! } : undefined,
        has: (name: string) => cookies.has(name),
        set: (name: string, value: string, options?: { maxAge?: number; secure?: boolean }) => {
          expect(options?.secure).toBe(true);
          if (options?.maxAge === 0) cookies.delete(name);
          else cookies.set(name, value);
          if (name.endsWith("session_challenge")) now().lives.challenge = options?.maxAge;
        },
      };
    },
    headers: async () => {
      const { cookies, headers } = now();
      const all = new Headers(headers);
      all.set("cookie", [...cookies].map(([name, value]) => `${name}=${value}`).join("; "));
      return all;
    },
  };
});

let neon: Awaited<ReturnType<typeof startNeon>>;
let printed: string;

beforeEach(async () => {
  neon = await startNeon();
  vi.stubEnv("SIGN_IN", "on");
  vi.stubEnv("SITE_ORIGIN", SITE);
  vi.stubEnv("NEON_AUTH_BASE_URL", neon.url);
  vi.stubEnv("NEON_AUTH_COOKIE_SECRET", "only-for-these-tests-0123456789abcdef");
  forgetTokens();
  forgetEmails();
  forgetTries();
  forgetErrors();
  printed = "";
  for (const stream of [process.stdout, process.stderr])
    vi.spyOn(stream, "write").mockImplementation((text) => {
      printed += String(text);
      return true;
    });
  for (const method of ["log", "info", "warn", "error", "debug"] as const)
    vi.spyOn(console, method).mockImplementation((...parts) => {
      printed += parts.map(String).join(" ");
    });
});

afterEach(() => {
  vi.useRealTimers();
  neon.stop();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  // Whatever a test did, nothing about a person is in the log.
  expect(printed).not.toMatch(/@|example\.com|eyJ|session_token|verifier|00000000-0000/);
});

class Browser {
  cookies = new Map<string, string>();
  lives: { challenge?: number } = {};

  run<Value>(work: () => Promise<Value>, headers: Record<string, string> = {}) {
    return jars.run(
      { cookies: this.cookies, lives: this.lives, headers: new Headers(headers) },
      work,
    );
  }

  post(
    route: (request: Request) => Promise<Response>,
    body: object = {},
    headers: Record<string, string> = { origin: SITE },
  ) {
    const sent = { "content-type": "application/json", ...headers };
    return this.run(
      () =>
        route(
          new Request(`${SITE}/api/auth/x`, {
            method: "POST",
            headers: sent,
            body: JSON.stringify(body),
          }),
        ),
      sent,
    );
  }

  /** Follows an address at Neon, and then our own end of the sign-in. Gives where the person lands. */
  async follow(address: string) {
    const answer = await fetch(address, { redirect: "manual" });
    return this.finish(answer.headers.get("location")!);
  }

  async finish(address: string) {
    const reply = await this.run(() => finish(new Request(address)));
    expect(reply.status).toBe(303);
    expect(reply.headers.get("cache-control")).toBe("no-store");
    return reply.headers.get("location")!;
  }

  async signIn(email: string, to = "/") {
    const reply = await this.post(askEmail, { email, to });
    expect(await reply.json()).toEqual({ state: "sent" });
    return this.follow(neon.emails.at(-1)!.link);
  }

  email = () => this.run(signedInEmail);
  credentials = () => this.run(() => backendCredentials("/api/v1/cases/status"));
}

const claims = ({ Authorization }: Record<string, string>) =>
  JSON.parse(Buffer.from(Authorization!.split(".")[1]!, "base64url").toString());
const stateOf = async (reply: Response) => [reply.status, (await reply.json()).state];

describe("the attempt, for the chat that waits (#586)", () => {
  const attempt = "0b0e5a1c-1f3d-4c8e-9a55-0123456789ab";
  const at = `#signed-in=${attempt}`;

  it("comes back at the end of its sign-in, by email and by Google", async () => {
    const browser = new Browser();
    await browser.post(askEmail, { email: "alex@example.com", to: "/", attempt });
    const { link } = neon.emails.at(-1)!;
    expect(await browser.follow(link)).toBe(`${SITE}/${at}`);
    expect(await browser.follow(link)).toBe(`${SITE}/sign-in?state=expired${at}`);
    const { url } = await (await browser.post(askGoogle, { to: "/", attempt })).json();
    const { origin, search } = new URL(url);
    expect(await browser.follow(`${origin}/google/yes${search}`)).toBe(`${SITE}/${at}`);
  });

  it("is nothing else than an id", async () => {
    const browser = new Browser();
    const wrongs = ["", "x", `${attempt}/`, `${attempt}#x`, { a: 1 }, [attempt]];
    for (const [at, wrong] of wrongs.entries()) {
      await browser.post(askEmail, { email: `alex${at}@example.com`, to: "/", attempt: wrong });
      expect(await browser.follow(neon.emails.at(-1)!.link)).toBe(`${SITE}/`);
    }
    const changed = `${SITE}/sign-in/finish?way=email&attempt=%2F%2Fevil.example`;
    expect(await browser.finish(changed)).toBe(`${SITE}/sign-in?state=expired`);
  });
});

describe("the code of an account (#586)", () => {
  const codeIn = async (browser: Browser) =>
    (await (await browser.post(askAccount)).json()).account;

  it("is the same for one person, another for the next, and says nothing about them", async () => {
    const [first, second] = [new Browser(), new Browser()];
    expect(await codeIn(first)).toBeNull();
    await first.signIn("alex@example.com");
    await second.signIn("alex@example.com");
    const code = await codeIn(first);
    expect(code).toMatch(/^[\w-]{43}$/);
    expect(await codeIn(second)).toBe(code);
    expect(await first.run(accountCode)).toBe(code);
    await first.post(askSignOut);
    expect(await codeIn(first)).toBeNull();
    await first.signIn("sam@example.com");
    expect(await codeIn(first)).toMatch(/^[\w-]{43}$/);
    expect(await codeIn(first)).not.toBe(code);
  });

  it("is not for another website", async () => {
    const reply = await new Browser().post(askAccount, {}, { origin: "https://evil.example" });
    expect(reply.status).toBe(403);
  });
});

describe("an email link", () => {
  it("signs a person in, and returns to the page where they were", async () => {
    const browser = new Browser();
    expect(await browser.email()).toBeUndefined();
    expect(await browser.signIn("alex@example.com", "/guides")).toBe(`${SITE}/guides`);
    expect(await browser.email()).toBe("alex@example.com");
  });

  it.each(["//evil.example", "https://evil.example", "/\\evil.example", "javascript:alert(1)"])(
    "never returns to %s, from the page or from a changed link",
    async (to) => {
      const browser = new Browser();
      expect(await browser.signIn("alex@example.com", to)).toBe(`${SITE}/`);
      const changed = `http://evil.example/sign-in/finish?way=email&to=${encodeURIComponent(to)}`;
      expect(new URL(await browser.finish(changed)).origin).toBe(SITE);
    },
  );

  it("works once, and not after its time", async () => {
    const browser = new Browser();
    await browser.signIn("alex@example.com");
    const { link } = neon.emails[0]!;
    expect(await new Browser().follow(link)).toBe(`${SITE}/sign-in?state=expired`);

    await browser.post(askEmail, { email: "alex@example.com", to: "/guides" });
    neon.endLinks();
    expect(await browser.follow(neon.emails[1]!.link)).toBe(
      `${SITE}/sign-in?state=expired&to=%2Fguides`,
    );
  });

  it("does not sign in another browser that gets the link", async () => {
    await new Browser().post(askEmail, { email: "alex@example.com" });
    const other = new Browser();
    expect(await other.follow(neon.emails[0]!.link)).toBe(`${SITE}/sign-in?state=unusable`);
    expect(await other.email()).toBeUndefined();

    // Also when that browser asked for a link of its own.
    await new Browser().post(askEmail, { email: "alex@example.com" });
    await other.post(askEmail, { email: "sam@example.com" });
    expect(await other.follow(neon.emails[1]!.link)).toBe(`${SITE}/sign-in?state=expired`);
    expect(await other.email()).toBeUndefined();
  });

  it("says the same when the cookie of the link has ended", async () => {
    neon.state.challengeSeconds = 60;
    const browser = new Browser();
    await browser.post(askEmail, { email: "alex@example.com" });
    // The life that Neon gives the cookie is the one that the browser gets.
    expect(browser.lives.challenge).toBe(60);
    browser.cookies.delete("__Secure-neon-auth.session_challenge");
    expect(await browser.follow(neon.emails[0]!.link)).toBe(`${SITE}/sign-in?state=unusable`);
  });

  it("counts an address that Neon says is wrong for the visitor", async () => {
    neon.state.invalid = ["odd@example.com"];
    const browser = new Browser();
    for (let at = 0; at < 10; at++)
      expect(await stateOf(await browser.post(askEmail, { email: "odd@example.com" }))).toEqual([
        400,
        "wrong-email",
      ]);
    expect(await stateOf(await browser.post(askEmail, { email: "sam@example.com" }))).toEqual([
      429,
      "limit-hour",
    ]);
  });

  it("gives the same reply for an address that Neon refuses", async () => {
    neon.state.refused = ["blocked@example.com"];
    const known = await new Browser().post(askEmail, { email: "alex@example.com" });
    const refused = await new Browser().post(askEmail, { email: "blocked@example.com" });
    expect(await stateOf(refused)).toEqual(await stateOf(known));
    expect([...refused.headers]).toEqual([...known.headers]);
  });

  it("asks for a real address, and stops at the limits without a call to Neon", async () => {
    const browser = new Browser();
    expect(await stateOf(await browser.post(askEmail, { email: "alex@" }))).toEqual([
      400,
      "wrong-email",
    ]);
    for (let at = 0; at < 3; at++) await browser.post(askEmail, { email: "alex@example.com" });
    expect(await stateOf(await browser.post(askEmail, { email: "alex@example.com" }))).toEqual([
      429,
      "limit-hour",
    ]);
    vi.stubEnv("SIGN_IN_EMAILS_PER_DAY", "3");
    expect(await stateOf(await browser.post(askEmail, { email: "sam@example.com" }))).toEqual([
      429,
      "limit-day",
    ]);
    expect(neon.calls).toHaveLength(3);
  });
});

describe("when the emails of the month are used up", () => {
  it("refuses a link without a call to Neon, and Google still works", async () => {
    vi.stubEnv("SIGN_IN_EMAILS_PER_MONTH", "1");
    const browser = new Browser();
    await browser.post(askEmail, { email: "alex@example.com" });
    expect(await stateOf(await browser.post(askEmail, { email: "sam@example.com" }))).toEqual([
      429,
      "limit-month",
    ]);
    expect(neon.calls).toHaveLength(1);
    expect((await browser.post(askGoogle)).status).toBe(200);
  });

  const from = (at: number) => ({ origin: SITE, "x-forwarded-for": `198.51.100.${at}` });
  const askFor = (name: string, at: number) =>
    new Browser().post(askEmail, { email: `${name}@example.com` }, from(at));

  it("is not the work of a visitor with too many tries, whose emails never go out", async () => {
    vi.stubEnv("SIGN_IN_CALLS_PER_VISITOR_HOUR", "1");
    vi.stubEnv("SIGN_IN_EMAILS_PER_MONTH", "2");
    expect((await askFor("alex", 1)).status).toBe(200);
    for (let at = 0; at < 30; at++)
      expect(await stateOf(await askFor(`person${at}`, 1))).toEqual([429, "limit-tries"]);
    expect((await askFor("sam", 2)).status).toBe(200);
    expect(await stateOf(await askFor("kim", 3))).toEqual([429, "limit-month"]);
    expect(neon.emails).toHaveLength(2);
  });

  it("does not count an email that found too many calls open, and counts one that Neon left open", async () => {
    vi.stubEnv("SIGN_IN_EMAILS_PER_MONTH", String(MOST_OPEN_EACH + 1));
    neon.state.mode = "hang";
    const waiting = Array.from({ length: MOST_OPEN_EACH }, (_, at) => askFor(`person${at}`, 1));
    await expect.poll(neon.hanging).toBe(MOST_OPEN_EACH);
    for (let at = 0; at < 3; at++)
      expect(await stateOf(await askFor("alex", 1))).toEqual([503, "unavailable"]);
    neon.stop();
    for (const reply of await Promise.all(waiting)) expect(reply.status).toBe(503);
    // One is left. Neon is away now, but the request left, so it counts.
    expect(await stateOf(await askFor("alex", 2))).toEqual([503, "unavailable"]);
    expect(await stateOf(await askFor("alex", 2))).toEqual([429, "limit-month"]);
  });
});

describe("Google", () => {
  const start = async (browser: Browser, to = "/about") => {
    const { url } = await (await browser.post(askGoogle, { to })).json();
    return new URL(url);
  };

  it("signs a person in", async () => {
    const browser = new Browser();
    const url = await start(browser);
    expect(await browser.follow(`${url.origin}/google/yes${url.search}`)).toBe(`${SITE}/about`);
    expect(await browser.email()).toBe("sam@example.com");
  });

  it("says so when the person cancels", async () => {
    const browser = new Browser();
    const url = await start(browser);
    expect(await browser.follow(`${url.origin}/google/no${url.search}`)).toBe(
      `${SITE}/sign-in?state=google-cancelled&to=%2Fabout`,
    );
    expect(await browser.finish(`${SITE}/sign-in/finish?way=google&error=invalid_code`)).toBe(
      `${SITE}/sign-in?state=google-failed`,
    );
  });
});

describe("the token", () => {
  it("is one that Neon signed, and is used again instead of asking each time", async () => {
    const browser = new Browser();
    await browser.signIn("alex@example.com");
    const first = await browser.credentials();
    expect(claims(first).email).toBe("alex@example.com");
    const [head, body, signature] = first.Authorization!.replace("Bearer ", "").split(".");
    const { keys } = await (await fetch(`${neon.url}/.well-known/jwks.json`)).json();
    const key = createPublicKey({ key: keys[0], format: "jwk" });
    expect(
      verify(null, Buffer.from(`${head}.${body}`), key, Buffer.from(signature!, "base64url")),
    ).toBe(true);

    expect(await browser.credentials()).toEqual(first);
    expect(neon.calls.filter((call) => call === "GET /token")).toHaveLength(1);
  });

  it("is a new one shortly before the old one ends", async () => {
    const browser = new Browser();
    await browser.signIn("alex@example.com");
    const first = await browser.credentials();
    vi.useFakeTimers({ now: Date.now() + 14.5 * 60_000, toFake: ["Date"] });
    expect(await browser.credentials()).not.toEqual(first);
  });

  it("is never another person's, with two people at once", async () => {
    const people = Array.from({ length: 6 }, (_, at) => ({
      email: `person${at}@example.com`,
      browser: new Browser(),
    }));
    for (const { email, browser } of people) await browser.signIn(email);
    for (let round = 0; round < 3; round++) {
      if (round === 1) forgetTokens();
      const got = await Promise.all(
        [...people, ...people].map(async ({ email, browser }) => [
          email,
          claims(await browser.credentials()).email,
          await browser.email(),
        ]),
      );
      for (const [email, token, shown] of got) expect([token, shown]).toEqual([email, email]);
    }
  });

  it("is the next person's after one signs out in the same browser", async () => {
    const browser = new Browser();
    await browser.signIn("alex@example.com");
    const old = new Map(browser.cookies);
    await browser.credentials();
    expect((await browser.post(askSignOut)).status).toBe(204);
    expect(browser.cookies.size).toBe(0);
    expect(await browser.email()).toBeUndefined();
    expect(await browser.credentials()).toEqual({});

    await browser.signIn("sam@example.com");
    expect(await browser.email()).toBe("sam@example.com");
    expect(claims(await browser.credentials()).email).toBe("sam@example.com");

    // The cookies from before are worth nothing: the token was forgotten, and Neon ended the session.
    const thief = new Browser();
    thief.cookies = old;
    expect(await thief.credentials()).toEqual({});
  });

  it("is the next person's when somebody signs in over an open session", async () => {
    const browser = new Browser();
    await browser.signIn("alex@example.com");
    await browser.credentials();
    await browser.signIn("sam@example.com");
    expect(await browser.email()).toBe("sam@example.com");
    expect(claims(await browser.credentials()).email).toBe("sam@example.com");
  });

  it("is forgotten also when a call about saved cars came while Neon ended the session", async () => {
    const browser = new Browser();
    await browser.signIn("alex@example.com");
    const old = new Browser();
    old.cookies = new Map(browser.cookies);
    let goOn = () => {};
    const until = new Promise<void>((done) => (goOn = done));
    neon.state.slow = { call: "POST /sign-out", until };
    const signingOut = browser.post(askSignOut);
    await expect.poll(() => neon.calls).toContain("POST /sign-out");
    expect(claims(await old.credentials()).email).toBe("alex@example.com");
    goOn();
    await signingOut;
    expect(await old.credentials()).toEqual({});
  });

  it("ends the sign-in here when the session has ended at Neon", async () => {
    const browser = new Browser();
    await browser.signIn("alex@example.com");
    neon.endSessions();
    expect(await browser.credentials()).toEqual({});
    expect(await browser.email()).toBeUndefined();
  });

  it("does not follow a cookie that somebody changed", async () => {
    const browser = new Browser();
    await browser.signIn("alex@example.com");
    const name = "__Secure-neon-auth.local.session_data";
    const [head, , signature] = browser.cookies.get(name)!.split(".");
    const body = Buffer.from(JSON.stringify({ user: { email: "sam@example.com" } }));
    browser.cookies.set(name, `${head}.${body.toString("base64url")}.${signature}`);
    expect(await browser.email()).toBeUndefined();
  });
});

describe("when Neon does not answer", () => {
  const hang = () => {
    neon.state.mode = "hang";
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  };
  /** Lets the time limit go by. */
  const wait = async <Value>(answer: Promise<Value>) => {
    await vi.advanceTimersByTimeAsync(10_000);
    return answer;
  };

  it("says so for a link, for Google and for a call about saved cars", async () => {
    const browser = new Browser();
    await browser.signIn("alex@example.com");
    hang();
    const ask = browser.post(askEmail, { email: "alex@example.com" });
    expect(await stateOf(await wait(ask))).toEqual([503, "unavailable"]);
    expect(await stateOf(await wait(browser.post(askGoogle)))).toEqual([503, "unavailable"]);
    const refused = expect(browser.credentials()).rejects.toThrow();
    await wait(refused);
    expect(printed).toContain('"place":"/api/auth/email","status":503');
  });

  it("closes the connection when the time is over", async () => {
    hang();
    const ask = new Browser().post(askGoogle);
    vi.useRealTimers();
    await expect.poll(neon.hanging).toBe(1);
    // The real time limit, so this test takes as long as a person would wait.
    expect(await stateOf(await ask)).toEqual([503, "unavailable"]);
    await expect.poll(neon.hanging).toBe(0);
    expect(openCalls()).toBe(0);
  }, 15_000);

  it("keeps few calls open at once, and refuses the next one at once", async () => {
    neon.state.mode = "hang";
    const from = (at: number) => ({ origin: SITE, "x-forwarded-for": `198.51.100.${at}` });
    const waiting = Array.from({ length: MOST_OPEN }, (_, at) =>
      new Browser().post(askGoogle, {}, from(at)),
    );
    await expect.poll(neon.hanging).toBe(MOST_OPEN);
    expect(await stateOf(await new Browser().post(askGoogle, {}, from(99)))).toEqual([
      503,
      "unavailable",
    ]);
    expect(neon.calls).toHaveLength(MOST_OPEN);
    neon.stop();
    for (const reply of await Promise.all(waiting)) expect(reply.status).toBe(503);
    expect(openCalls()).toBe(0);
  });

  it("lets one visitor keep only some of them open", async () => {
    const from = (at: number) => ({ origin: SITE, "x-forwarded-for": `198.51.100.${at}` });
    const ask = (at: number) => new Browser().post(askGoogle, {}, from(at));
    // Calls that have ended do not count, also those that failed.
    for (const mode of ["up", 500] as const) {
      neon.state.mode = mode;
      for (let at = 0; at <= MOST_OPEN_EACH; at++) await ask(1);
    }
    const before = neon.calls.length;
    expect(before).toBe(2 * (MOST_OPEN_EACH + 1));
    neon.state.mode = "hang";
    const waiting = Array.from({ length: MOST_OPEN_EACH }, () => ask(1));
    await expect.poll(neon.hanging).toBe(MOST_OPEN_EACH);
    expect(await stateOf(await ask(1))).toEqual([503, "unavailable"]);
    expect(neon.calls).toHaveLength(before + MOST_OPEN_EACH);
    // Another visitor still gets through.
    waiting.push(ask(2));
    await expect.poll(neon.hanging).toBe(MOST_OPEN_EACH + 1);
    neon.stop();
    await Promise.all(waiting);
    expect(openCalls()).toBe(0);
  });

  it("still shows who is signed in, without a call", async () => {
    const browser = new Browser();
    await browser.signIn("alex@example.com");
    const before = neon.calls.length;
    neon.state.mode = "hang";
    expect(await browser.email()).toBe("alex@example.com");
    expect(neon.calls).toHaveLength(before);
  });

  it("still signs out here", async () => {
    const browser = new Browser();
    await browser.signIn("alex@example.com");
    hang();
    expect((await wait(browser.post(askSignOut))).status).toBe(204);
    expect(browser.cookies.size).toBe(0);
  });

  it.each([429, 500, 503])("treats %i from Neon as not available", async (mode) => {
    neon.state.mode = mode;
    expect(await stateOf(await new Browser().post(askEmail, { email: "a@example.com" }))).toEqual([
      503,
      "unavailable",
    ]);
  });

  it("says so at the end of a sign-in, and leaves nobody half signed in", async () => {
    const browser = new Browser();
    await browser.post(askEmail, { email: "alex@example.com" });
    const { headers } = await fetch(neon.emails[0]!.link, { redirect: "manual" });
    neon.state.mode = 500;
    expect(await browser.finish(headers.get("location")!)).toBe(
      `${SITE}/sign-in?state=unavailable`,
    );
    expect(await browser.email()).toBeUndefined();
  });

  it.each(["before", "after"])(
    "shows nobody when it breaks %s the new session, and not the person before",
    async (when) => {
      const browser = new Browser();
      await browser.signIn("alex@example.com");
      await browser.post(askEmail, { email: "sam@example.com" });
      const { headers } = await fetch(neon.emails.at(-1)!.link, { redirect: "manual" });
      if (when === "before") neon.state.mode = 500;
      else neon.state.breaksAfterSignIn = true;
      expect(await browser.finish(headers.get("location")!)).toBe(
        `${SITE}/sign-in?state=unavailable`,
      );
      neon.state.mode = "up";
      expect(await browser.email()).toBeUndefined();
      expect(await browser.run(accountCode)).toBeUndefined();
      // So nothing can be saved, for either of the two.
      expect(await browser.credentials()).toEqual({});
    },
  );
});

describe("a visitor with too many tries", () => {
  it("is told so for Google and at the end of a sign-in, can still sign out, and stops nobody else", async () => {
    vi.stubEnv("SIGN_IN_CALLS_PER_VISITOR_HOUR", "3");
    const browser = new Browser();
    await browser.signIn("alex@example.com");
    expect((await browser.post(askGoogle)).status).toBe(200);
    const before = neon.calls.length;
    expect(await stateOf(await browser.post(askGoogle))).toEqual([429, "limit-tries"]);
    browser.cookies.set("__Secure-neon-auth.session_challenge", "x");
    const end = `${SITE}/sign-in/finish?way=email&neon_auth_session_verifier=x`;
    expect(await browser.finish(end)).toBe(`${SITE}/sign-in?state=limit-tries`);
    // A new token has a limit of its own, so saved cars still open.
    expect(claims(await browser.credentials()).email).toBe("alex@example.com");
    expect((await browser.post(askSignOut)).status).toBe(204);
    expect(browser.cookies.size).toBe(0);
    expect(neon.calls.slice(before)).toEqual(["GET /token"]);
    const other = { origin: SITE, "x-forwarded-for": "198.51.100.7" };
    expect((await new Browser().post(askGoogle, {}, other)).status).toBe(200);
  });
});

describe("a visitor who asked for too many tokens", () => {
  const newToken = (browser: Browser) => {
    forgetTokens();
    return browser.credentials();
  };

  it("gets 300 in an hour, hears of the next one, and stays signed in", async () => {
    vi.useFakeTimers({ now: Date.now(), toFake: ["Date"] });
    const browser = new Browser();
    await browser.signIn("alex@example.com");
    for (let at = 0; at < 300; at++) await newToken(browser);
    const before = neon.calls.length;
    const cookies = new Map(browser.cookies);
    // An error, and never the empty answer that means "signed out".
    await expect(newToken(browser)).rejects.toThrow(TooManyTries);
    expect(neon.calls).toHaveLength(before);
    expect(browser.cookies).toEqual(cookies);
    expect(await browser.email()).toBe("alex@example.com");

    // The other calls have their own 60, and one hour after the first token there is room again.
    expect((await browser.post(askGoogle)).status).toBe(200);
    vi.setSystemTime(Date.now() + 3_600_000);
    expect(claims(await newToken(browser)).email).toBe("alex@example.com");
  });

  it("can go on with a token that we still have, and stops nobody else", async () => {
    vi.stubEnv("SIGN_IN_TOKENS_PER_VISITOR_HOUR", "1");
    const [first, second] = [new Browser(), new Browser()];
    await first.signIn("alex@example.com");
    await second.signIn("sam@example.com");
    const token = await first.credentials();
    await expect(second.credentials()).rejects.toThrow(TooManyTries);
    expect(await first.credentials()).toEqual(token);
    const elsewhere = { "x-forwarded-for": "198.51.100.7" };
    const other = await second.run(() => backendCredentials("/api/v1/cases/status"), elsewhere);
    expect(claims(other).email).toBe("sam@example.com");
  });

  it("shares the limit of open calls with everything else", async () => {
    const browser = new Browser();
    await browser.signIn("alex@example.com");
    neon.state.mode = "hang";
    const waiting = Array.from({ length: MOST_OPEN_EACH }, () => new Browser().post(askGoogle));
    await expect.poll(neon.hanging).toBe(MOST_OPEN_EACH);
    await expect(browser.credentials()).rejects.toThrow(SignInUnavailable);
    neon.stop();
    await Promise.all(waiting);
  });
});

describe("a call from another website", () => {
  const ROUTES = [askEmail, askGoogle, askSignOut];
  it.each([
    ["another origin", { origin: "https://evil.example" }],
    ["no origin", {}],
    ["an origin of null", { origin: "null" }],
    ["an origin that starts like ours", { origin: `${SITE}.evil.example` }],
    ["ours without https", { origin: SITE.replace("https", "http") }],
    ["another site", { origin: SITE, "sec-fetch-site": "cross-site" }],
    ["another part of our domain", { origin: SITE, "sec-fetch-site": "same-site" }],
  ])("is refused with %s", async (_, headers) => {
    const browser = new Browser();
    await browser.signIn("alex@example.com");
    const before = neon.calls.length;
    for (const route of ROUTES)
      expect((await browser.post(route, { email: "sam@example.com" }, headers)).status).toBe(403);
    expect(await browser.email()).toBe("alex@example.com");
    expect(neon.calls).toHaveLength(before);
  });

  it("gets the usual 404 while sign-in is off", async () => {
    vi.stubEnv("SIGN_IN", "");
    for (const route of ROUTES) expect((await new Browser().post(route)).status).toBe(404);
    expect(neon.calls).toEqual([]);
  });
});
