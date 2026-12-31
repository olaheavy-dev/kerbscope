import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import { listen, send, startWeb } from "../own-servers";
import { car } from "../src/lib/reportCard/testing/cars";
import { startNeon } from "../stand-in-neon";

// Signing in (#567), on our own copy of the built server with sign-in on, and a stand-in for Neon. The other specs
// use the usual server, where it is off: the last tests here hold what that means.

const COOKIE_SECRET = "only-for-these-tests-0123456789abcdef";
const PERSON = "alex@example.com";
const LONG_PERSON = "alexandria.featherstonehaugh.the.third@a-rather-long-domain.example.com";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
/** Safari takes a secure cookie only over https, and these tests have none. A person checks it before accounts open. */
const ONLY_HTTPS = "no secure cookie without https";
/** What these files had before accounts. */
const FILES = [
  ["/icon.svg", "public, max-age=0, must-revalidate"],
  ["/licences.txt", "public, max-age=0"],
  ["/health/live", "s-maxage=31536000"],
] as const;
const WIDTHS = [360, 390, 768, 1024, 1440, 1920];

let neon: Awaited<ReturnType<typeof startNeon>>;
let web: Awaited<ReturnType<typeof startWeb>>;
let site: string;
let collector: Awaited<ReturnType<typeof listen>>;
/** Everything that the web server sent to its stand-in for Grafana. */
let traces: string;

test.describe("with sign-in on", () => {
  test.beforeEach(async ({ page }) => {
    neon = await startNeon();
    traces = "";
    collector = await listen((incoming, reply) => {
      incoming.on("data", (part: Buffer) => (traces += part.toString("latin1")));
      incoming.on("end", () => reply.writeHead(200).end());
    });
    web = await startSite();
    site = `http://127.0.0.1:${web.port}`;
    await page.route("**/api/v1/vehicles/sample-cars", (route) =>
      route.fulfill({ json: { plates: [] } }),
    );
    await page.clock.setFixedTime(new Date());
  });

  async function startSite(more: Record<string, string> = {}) {
    const started = await startWeb((origin) => ({
      SIGN_IN: "on",
      SITE_ORIGIN: origin,
      NEON_AUTH_BASE_URL: neon.url,
      NEON_AUTH_COOKIE_SECRET: COOKIE_SECRET,
      SIGN_IN_EMAILS_PER_DAY: "5",
      OTEL_EXPORTER_OTLP_ENDPOINT: `http://127.0.0.1:${collector.port}`,
      OTEL_BSP_SCHEDULE_DELAY: "100",
      ...more,
    }));
    await expect.poll(() => send(started.port, "/sign-in").catch(() => 0)).toBe(200);
    return started;
  }

  test.afterEach(() => {
    const printed = web.output();
    web.stop();
    neon.stop();
    collector.server.closeAllConnections();
    collector.server.close();
    // Whatever a test did: no address, token, cookie or user id in the server's log or in its traces.
    for (const text of [printed, traces])
      expect(text).not.toMatch(/@example|%40|eyJ|session_token|verifier|00000000-0000/);
  });

  const field = (page: Page) => page.getByLabel("Email address");
  const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

  async function askForLink(page: Page, email = PERSON) {
    await field(page).fill(email);
    await button(page, "Send sign-in link").click();
  }

  async function signIn(page: Page, email = PERSON) {
    await page.goto(`${site}/sign-in`);
    await askForLink(page, email);
    await expect(page.getByText("Check your email")).toBeVisible();
    await page.goto(neon.emails.at(-1)!.link);
    await page.waitForURL(`${site}/`);
  }

  /** Names, sizes, no sideways scroll, and the picture. */
  async function look(page: Page, name: string) {
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(
      violations.flatMap(({ id, nodes }) => nodes.map(({ html }) => `${id}: ${html}`)),
    ).toEqual([]);
    for (const target of await page
      .locator("main button, main input, [data-account] :is(a, button)")
      .all())
      if (await target.isVisible())
        expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
  }

  test("the page has its words and picture, at every width", async ({ page }) => {
    const refused: string[] = [];
    page.on("console", (line) => line.type() === "error" && refused.push(line.text()));
    page.on("pageerror", (error) => refused.push(error.message));
    await page.goto(`${site}/sign-in`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in to save cars");
    await expect(
      page.getByRole("img", { name: /^Miniature royal blue garage tray/ }),
    ).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    await look(page, "page");
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}`).toBe(
        width,
      );
    }
    expect(refused).toEqual([]);
  });

  test("an email link signs in, and the menu signs out", async ({ page, browserName }) => {
    test.skip(browserName === "webkit", ONLY_HTTPS);
    await page.goto(`${site}/guides`);
    await page.getByRole("link", { name: "Sign in" }).click();
    await expect(page).toHaveURL(`${site}/sign-in?to=%2Fguides`);
    await askForLink(page);
    await expect(page.getByRole("status").first()).toBeFocused();
    await expect(page.getByRole("status").first()).toContainText(PERSON);
    expect(page.url()).not.toContain("alex");
    await look(page, "sent");

    await page.goto(neon.emails[0]!.link);
    await expect(page).toHaveURL(`${site}/guides`);
    // The end of a sign-in is in the traces, without what Neon put in its address.
    await expect.poll(() => traces).toContain("/sign-in/finish");
    const account = button(page, `Account, ${PERSON}`);
    await expect(account).toBeVisible();
    await expect(page.getByRole("link", { name: "Sign in" })).toHaveCount(0);

    // With the keyboard alone.
    await account.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText("Signed in as")).toBeVisible();
    await look(page, "menu");
    await page.keyboard.press("Tab");
    await expect(button(page, "Sign out")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`${site}/`);
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
    expect(await page.context().cookies()).toEqual([]);
  });

  test("keeps the theme that a person chose, from the first moment", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("kerbscope-theme", "light"));
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto(`${site}/sign-in`);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });

  test("the header stays right when a person goes from page to page", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName === "webkit", ONLY_HTTPS);
    const wrong: string[] = [];
    page.on("console", (line) => line.type() === "error" && wrong.push(line.text()));
    page.on("pageerror", (error) => wrong.push(error.message));
    await page.goto(`${site}/guides`);
    await expect(page.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      /to=%2Fguides$/,
    );
    await signIn(page);
    const account = button(page, `Account, ${PERSON}`);
    await expect(account).toBeVisible();
    // Next.js fetches these before the press, and shows them without a new load.
    await page.evaluate(() => Object.assign(window, { isSameLoad: true }));
    const guides = page.getByRole("contentinfo").getByRole("link", { name: "Guides" });
    await guides.click();
    await expect(page).toHaveURL(`${site}/guides`);
    await expect(account).toBeVisible();
    await page.locator("main").getByRole("link").first().click();
    await expect(page).toHaveURL(/\/guides\/./);
    await expect(account).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(`${site}/guides`);
    await expect(account).toBeVisible();
    expect(await page.evaluate(() => "isSameLoad" in window)).toBe(true);
    expect(wrong).toEqual([]);
  });

  test("a signed-in person has no use for the sign-in page", async ({ page, browserName }) => {
    test.skip(browserName === "webkit", ONLY_HTTPS);
    await signIn(page, LONG_PERSON);
    await page.goto(`${site}/sign-in?to=%2Fabout`);
    await expect(page).toHaveURL(`${site}/about`);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.getByRole("button", { name: /^Account, / }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width}`).toBe(
        width,
      );
      const box = (await page.getByText("Signed in as").locator("..").boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      await page.keyboard.press("Escape");
    }
    // Nothing of this page is kept, so the next person at this computer cannot go back to it.
    expect((await page.reload())!.headers()["cache-control"]).toContain("no-store");
    const cookies = await page.context().cookies();
    expect(cookies.length).toBeGreaterThan(0);
    for (const cookie of cookies) expect(cookie).toMatchObject({ httpOnly: true, secure: true });
  });

  test("a used link offers a new one", async ({ page, browserName }) => {
    test.skip(browserName === "webkit", ONLY_HTTPS);
    await signIn(page);
    await page.context().clearCookies();
    await page.goto(neon.emails[0]!.link);
    await expect(page).toHaveURL(`${site}/sign-in?state=expired`);
    await expect(page.getByText("This sign-in link has expired or was already used")).toBeVisible();
    await expect(button(page, "Send a new link")).toBeVisible();
    await look(page, "expired");
  });

  test("a link whose cookie has ended says so", async ({ page, browserName }) => {
    test.skip(browserName === "webkit", ONLY_HTTPS);
    neon.state.challengeSeconds = 1;
    await page.goto(`${site}/sign-in`);
    await askForLink(page);
    await expect(page.getByText("Check your email")).toBeVisible();
    await expect.poll(() => page.context().cookies()).toEqual([]);
    await page.goto(neon.emails[0]!.link);
    const message = page.getByRole("group", { name: "This link cannot be used in this browser" });
    await expect(message).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(button(page, "Continue with Google")).toBeFocused();
  });

  test("a link in another browser says so", async ({ page, browserName }) => {
    test.skip(browserName === "webkit", ONLY_HTTPS);
    await page.goto(`${site}/sign-in`);
    await askForLink(page);
    await expect(page.getByText("Check your email")).toBeVisible();
    await page.context().clearCookies();
    await page.goto(neon.emails[0]!.link);
    await expect(page.getByText("This link cannot be used in this browser")).toBeVisible();
    await look(page, "unusable");
  });

  test("a wrong address is told beside the field", async ({ page }) => {
    await page.goto(`${site}/sign-in`);
    await askForLink(page, "alex@example");
    await expect(field(page)).toBeFocused();
    await expect(field(page)).toHaveAccessibleDescription(/Enter a valid email address/);
    await look(page, "wrong-email");
    expect(neon.emails).toEqual([]);
  });

  test("Google signs in, and says so when it is cancelled", async ({ page, browserName }) => {
    test.skip(browserName === "webkit", ONLY_HTTPS);
    await page.goto(`${site}/sign-in?to=%2Fabout`);
    await button(page, "Continue with Google").click();
    await page.getByRole("link", { name: "Cancel" }).click();
    await expect(page.getByText("Google sign-in was cancelled")).toBeVisible();
    await look(page, "google-cancelled");
    await button(page, "Continue with Google").click();
    await page.getByRole("link", { name: /^Continue as/ }).click();
    await expect(page).toHaveURL(`${site}/about`);
    await expect(button(page, "Account, sam@example.com")).toBeVisible();
  });

  test("the limits for an hour and for a day", async ({ page }) => {
    const post = (email: string) =>
      page.request.post(`${site}/api/auth/email`, { headers: { origin: site }, data: { email } });
    for (let at = 0; at < 3; at++) expect((await post(PERSON)).status()).toBe(200);
    await page.goto(`${site}/sign-in`);
    await askForLink(page);
    await expect(page.getByText("We cannot send another sign-in link yet")).toBeVisible();
    await look(page, "limit-hour");
    for (const name of ["sam", "kim"]) await post(`${name}@example.com`);
    await button(page, "Send sign-in link").click();
    await expect(page.getByText("We cannot send more sign-in links today")).toBeVisible();
    await look(page, "limit-day");
    expect(neon.emails).toHaveLength(5);
  });

  test("the limit for a month, and Google after it", async ({ page, browserName }) => {
    web.stop();
    web = await startSite({ SIGN_IN_EMAILS_PER_MONTH: "1" });
    site = `http://127.0.0.1:${web.port}`;
    await page.goto(`${site}/sign-in`);
    await askForLink(page);
    await button(page, "Send a new link").click();
    await askForLink(page, "kim@example.com");
    await expect(page.getByText("Email sign-in is not available until next month")).toBeVisible();
    await look(page, "limit-month");
    expect(neon.emails).toHaveLength(1);
    if (browserName === "webkit") return; // ONLY_HTTPS
    await button(page, "Continue with Google").click();
    await page.getByRole("link", { name: /^Continue as/ }).click();
    await expect(button(page, "Account, sam@example.com")).toBeVisible();
  });

  test("Neon away, and the browser offline", async ({ page }) => {
    await page.goto(`${site}/sign-in`);
    neon.state.mode = 503;
    await askForLink(page);
    await expect(page.getByText("Sign-in is not available right now")).toBeVisible();
    await look(page, "unavailable");
    await page.context().setOffline(true);
    await button(page, "Send sign-in link").click();
    await expect(page.getByText("You are offline")).toBeVisible();
    await look(page, "offline");
  });

  test("while Neon never answers, the page waits and the other pages do not", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName === "webkit", ONLY_HTTPS);
    await signIn(page);
    neon.state.mode = "hang";
    const before = neon.calls.length;
    await page.goto(`${site}/about`);
    await expect(button(page, `Account, ${PERSON}`)).toBeVisible();
    expect(neon.calls).toHaveLength(before);

    await page.context().clearCookies();
    await page.goto(`${site}/sign-in`);
    await askForLink(page);
    await expect(button(page, "Sending...")).toBeDisabled();
    await look(page, "sending");
    expect(neon.hanging()).toBe(1);
    await expect(page.getByText("Sign-in is not available right now")).toBeVisible({
      timeout: 12_000,
    });
    // The call has really ended, also in the production build, where Next.js puts its own `fetch` around ours.
    await expect.poll(neon.hanging).toBe(0);
  });

  test("the header stays one row beside the account, at every width", async ({
    page,
    browserName,
  }) => {
    const oneRow = async (path: string) => {
      await page.goto(site + path);
      for (const width of [320, 360, 390, 639, 640, 700, 767, 768, 820, 1024, 1280, 1920]) {
        await page.setViewportSize({ width, height: 900 });
        const { height } = (await page.getByRole("banner").boundingBox())!;
        expect(height, `${path} at ${width} px`).toBeLessThan(72);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      }
    };
    for (const path of ["/", "/about"]) await oneRow(path);
    if (browserName === "webkit") return;
    await signIn(page, LONG_PERSON);
    for (const path of ["/", "/about"]) await oneRow(path);
    // The words of My cars show wherever there is room for them.
    const words = page.getByRole("button", { name: "My cars" }).getByText("My cars");
    for (const [width, isShown] of [
      [360, false],
      [390, true],
      [639, true],
      [640, false],
      [768, true],
      [1920, true],
    ] as const) {
      await page.setViewportSize({ width, height: 900 });
      expect((await words.boundingBox())!.width > 1, `${width} px`).toBe(isShown);
    }
  });

  test("every page with the account in its header runs only its own scripts", async ({ page }) => {
    const refused: string[] = [];
    page.on("console", (message) => {
      if (/content security policy/i.test(message.text())) refused.push(message.text());
    });
    const scriptsOf = (path: string) =>
      page.goto(site + path).then((reply) => {
        const policy = reply!.headers()["content-security-policy"]!;
        return policy.match(/script-src[^;]*/)![0];
      });
    for (const path of ["/", "/about", "/privacy", "/guides", "/with-account/about", "/sign-in"]) {
      const scripts = await scriptsOf(path);
      expect(scripts).toContain("'strict-dynamic'");
      expect(scripts).not.toContain("unsafe-inline");
      // The page works: its scripts ran, also after a press on a link inside the website.
      await page
        .getByRole("button", { name: /Use (dark|light) theme|theme/i })
        .first()
        .click();
    }
    await page.goto(`${site}/about`);
    await page.getByRole("contentinfo").getByRole("link", { name: "Guides", exact: true }).click();
    await expect(page).toHaveURL(`${site}/guides`);
    expect(refused).toEqual([]);
  });

  test("a page says what its real address is, also at the address of its twin", async ({
    request,
  }) => {
    for (const [asked, real] of [
      ["/", "/"],
      ["/about", "/about"],
      ["/with-account/about", "/about"],
    ]) {
      const { link } = (await request.get(site + asked)).headers();
      expect(link).toContain(`<${site}${real}>; rel="canonical"`);
      expect(link!.match(/canonical/g)).toHaveLength(1);
    }
  });

  test("signing out works in every tab, and the next person sees only their own", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName === "webkit", ONLY_HTTPS);
    await signIn(page);
    const other = await page.context().newPage();
    await other.goto(`${site}/about`);
    await button(page, `Account, ${PERSON}`).click();
    await button(page, "Sign out").click();
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
    await other.reload();
    await expect(other.getByRole("link", { name: "Sign in" })).toBeVisible();
    await signIn(page, "sam@example.com");
    await expect(button(page, "Account, sam@example.com")).toBeVisible();
    await expect(page.locator("body")).not.toContainText(PERSON);
  });

  test("a call from another website changes nothing", async ({ page, browserName }) => {
    test.skip(browserName === "webkit", ONLY_HTTPS);
    await signIn(page);
    // A page of another origin, whose form and script the browser marks as such.
    await page.route("http://evil.example/", (route) =>
      route.fulfill({ contentType: "text/html", body: "<!doctype html><title>x</title>" }),
    );
    await page.goto("http://evil.example/");
    const answered = page.waitForResponse(`${site}/api/auth/sign-out`);
    await page.evaluate((address) => {
      const form = Object.assign(document.createElement("form"), {
        method: "POST",
        action: address,
      });
      document.body.append(form);
      form.submit();
    }, `${site}/api/auth/sign-out`);
    expect((await answered).status()).toBe(403);
    await page.waitForURL(`${site}/api/auth/sign-out`);
    await page.goto(`${site}/about`);
    await expect(button(page, `Account, ${PERSON}`)).toBeVisible();
  });
});

test.describe("with sign-in off", () => {
  test("a page is made once and can be kept, as it was before accounts", async ({ request }) => {
    for (const path of ["/", "/about", "/privacy", "/guides", "/guides/is-my-garage-bill-right"]) {
      const response = await request.get(path);
      const headers = response.headers();
      expect(headers["cache-control"], path).toBe("s-maxage=31536000");
      expect(headers["x-nextjs-prerender"], path).toContain("1");
      expect(headers.etag, path).toBeTruthy();
      const again = await request.get(path, { headers: { "if-none-match": headers.etag! } });
      expect(again.status(), path).toBe(304);
    }
    for (const [path, cache] of FILES)
      expect((await request.get(path)).headers()["cache-control"], path).toBe(cache);
  });

  test("no page has a Sign in button, a cookie, or an address for it", async ({
    page,
    request,
  }) => {
    for (const path of ["/", "/about", "/guides"]) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      await expect(page.getByRole("link", { name: "Sign in" })).toHaveCount(0);
      await expect(page.locator("[data-account]")).toHaveCount(0);
    }
    const missing = await request.get("/a-page-that-does-not-exist");
    for (const path of ["/sign-in", "/sign-in/finish?way=email", "/with-account/about"]) {
      const response = await request.get(path);
      expect(response.status()).toBe(404);
      expect(response.headers()["content-security-policy"]).toBe(
        missing.headers()["content-security-policy"],
      );
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "We could not find that page",
      );
    }
    for (const call of ["email", "google", "sign-out"])
      expect((await request.post(`/api/auth/${call}`)).status()).toBe(404);
    expect(await page.context().cookies()).toEqual([]);
  });

  test("the chat has nothing to save with, and the calls for it are not there (#586)", async ({
    page,
    request,
  }) => {
    await page.route("**/api/v1/vehicles/audit", (route) => route.fulfill({ json: car() }));
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.getByLabel(/number plate$/).fill("YP17 KRI");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("article", { name: "Result for YP17 KRI" })).toBeVisible();
    await expect(page.getByRole("button", { name: /save|my cars/i })).toHaveCount(0);
    expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
    for (const path of ["save-car", "open-car", "delete-car"])
      expect((await request.post(`/api/v1/cases/${path}`, { data: {} })).status()).toBe(404);
  });

  test("the server does not start with sign-in on and a setting missing", async () => {
    const broken = await startWeb({ SIGN_IN: "on", NEON_AUTH_COOKIE_SECRET: "short-secret-value" });
    try {
      await expect.poll(broken.output).toContain("NEON_AUTH_COOKIE_SECRET");
      expect(broken.output()).not.toContain("short-secret-value");
      expect(await send(broken.port, "/").catch(() => 500)).toBe(500);
    } finally {
      broken.stop();
    }
  });
});
