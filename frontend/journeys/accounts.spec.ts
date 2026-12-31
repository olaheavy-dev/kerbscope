import { expect, type Page, test } from "@playwright/test";

import { originFor, ports } from "../browser-ports";
import { send, startApi, startWeb } from "../own-servers";
import { startNeon } from "../stand-in-neon";

// Accounts (#567), with the real web server and API. Sign-in is off on the usual server, so these start their own
// copy with it on. Neon is the one thing that is not real: nobody signs in with the real one in a test.
let neon: Awaited<ReturnType<typeof startNeon>>;
let web: Awaited<ReturnType<typeof startWeb>>;
let site: string;

test.beforeEach(async () => {
  neon = await startNeon();
  web = await startWeb((origin) => ({
    API_BASE_URL: originFor(ports.api),
    SIGN_IN: "on",
    SITE_ORIGIN: origin,
    NEON_AUTH_BASE_URL: neon.url,
    NEON_AUTH_COOKIE_SECRET: "only-for-these-tests-0123456789abcdef",
  }));
  site = `http://127.0.0.1:${web.port}`;
  await expect.poll(() => send(web.port, "/").catch(() => 0)).toBe(200);
});

test.afterEach(() => {
  web.stop();
  neon.stop();
});

test("a person signs in with an email link, checks a car, and signs out", async ({ page }) => {
  await page.goto(`${site}/guides`);
  await page.getByRole("link", { name: "Sign in" }).click();
  await page.getByLabel("Email address").fill("alex@example.com");
  await page.getByRole("button", { name: "Send sign-in link" }).click();
  await expect(page.getByText("Check your email")).toBeVisible();

  await page.goto(neon.emails[0]!.link);
  await expect(page).toHaveURL(`${site}/guides`);
  const account = page.getByRole("button", { name: "Account, alex@example.com" });
  await expect(account).toBeVisible();

  await page.goto(site);
  await expect(page.getByText("For testing: made-up cars only.")).toBeVisible();
  await page.getByLabel(/number plate$/).fill("YP17 KRI");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByRole("article", { name: "Result for YP17 KRI" })).toBeVisible();
  // Checking a car says nothing to Neon, also for a person who is signed in.
  expect(neon.calls).not.toContain("GET /token");

  await account.click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await page.goto(`${site}/about`);
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
});

test("a person checks a car from start to finish, is never asked to sign in, and Neon is away", async ({
  page,
}) => {
  neon.state.mode = "hang";
  await page.goto(site);
  await expect(page.getByText("For testing: made-up cars only.")).toBeVisible();
  await page.getByLabel(/number plate$/).fill("YP17 KRI");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  const card = page.getByRole("article", { name: "Result for YP17 KRI" });
  await expect(card).toBeVisible();

  await page.getByLabel(/number plate$/).fill("Can I rely on it?");
  await page.getByLabel(/number plate$/).press("Enter");
  await page.getByRole("button", { name: "Car history and MOT" }).click();
  await expect(page.getByRole("article", { name: "Answer" })).toBeVisible();

  await card.getByRole("button", { name: /^View details/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sign in to save cars" })).toHaveCount(0);
  // The chat's own address (src/lib/chat/useChatStep.ts), and not the sign-in page.
  expect(new URL(page.url()).pathname).toBe("/chat");
  expect(neon.calls).toEqual([]);
});

test.describe("saved cars", () => {
  let api: Awaited<ReturnType<typeof startApi>>;
  let shop: Awaited<ReturnType<typeof startWeb>>;
  let home: string;

  test.beforeEach(async () => {
    test.setTimeout(120_000);
    api = await startApi({
      NeonAuth__BaseUrl: neon.url,
      VisitorLimits__Burst: "10000",
      VisitorLimits__AtOnce: "100",
    });
    shop = await startWeb((origin) => ({
      API_BASE_URL: `http://127.0.0.1:${api.port}`,
      SIGN_IN: "on",
      SITE_ORIGIN: origin,
      NEON_AUTH_BASE_URL: neon.url,
      NEON_AUTH_COOKIE_SECRET: "only-for-these-tests-0123456789abcdef",
    }));
    home = `http://127.0.0.1:${shop.port}`;
    await expect.poll(api.output, { timeout: 45_000 }).toContain("Now listening on");
    await expect.poll(() => send(shop.port, "/").catch(() => 0)).toBe(200);
  });
  test.afterEach(() => {
    const printed = api.output() + shop.output();
    api.stop();
    shop.stop();
    // Nothing about a person or a car in a log.
    expect(printed).not.toMatch(/@example|%40|eyJ|00000000-0000|YP17|LD21|MK15/i);
  });

  const box = (page: Page) => page.getByLabel(/number plate$/);
  const button = (page: Page, name: string | RegExp) =>
    page.getByRole("button", { name, exact: typeof name === "string" });

  async function check(page: Page, plate: string) {
    await box(page).fill(plate);
    await box(page).press("Enter");
    await expect(page.getByRole("article", { name: `Result for ${plate}` }).last()).toBeVisible();
  }
  /** On the sign-in page: asks for the link and opens it in this tab. */
  async function finishSignIn(page: Page) {
    await page.getByLabel("Email address").fill("alex@example.com");
    await button(page, "Send sign-in link").click();
    await expect(page.getByText("Check your email")).toBeVisible();
    await page.goto(neon.emails.at(-1)!.link);
  }

  test("a person saves a car, signs in, and comes back to the same car", async ({ page }) => {
    await page.goto(home);
    await check(page, "YP17 KRI");
    await button(page, "Save car, YP17 KRI").click();
    await page
      .getByRole("group", { name: "Sign in to save this car" })
      .getByRole("link", { name: "Sign in" })
      .click();
    await finishSignIn(page);
    await expect(button(page, "Saved, YP17 KRI")).toBeVisible();
    await button(page, "View").click();
    const saved = page.getByRole("listitem", { name: /^YP17 KRI/ });
    // The same answer as in the chat, worked out by our server from its own check.
    const headline = "Worth viewing, but ask about 2 items from the last MOT";
    await expect(page.locator('article[aria-label="Result for YP17 KRI"]')).toContainText(headline);
    await expect(saved).toContainText(headline);
    await expect(saved).toContainText(/MOT (until|ended on) /);
    await expect(saved).toContainText("Checked ");

    // Another browser finds it too.
    const context = await page.context().browser()!.newContext();
    const other = await context.newPage();
    await other.goto(`${home}/sign-in`);
    await finishSignIn(other);
    await other.waitForURL(`${home}/`);
    await button(other, "My cars").click();
    await expect(other.getByRole("listitem", { name: /^YP17 KRI/ })).toBeVisible();
    await context.close();
  });

  test("a person keeps two cars, opens one, checks it again, and deletes", async ({ page }) => {
    await page.goto(`${home}/sign-in`);
    await finishSignIn(page);
    await page.waitForURL(`${home}/`);
    for (const plate of ["LD21 VWI", "MK15 CLI"]) {
      await check(page, plate);
      await button(page, `Save car, ${plate}`).click();
      await expect(button(page, `Saved, ${plate}`)).toBeVisible();
    }
    // It fits two topics, so the chat asks which one.
    await box(page).fill("Can I rely on it?");
    await box(page).press("Enter");
    await button(page, "Car history and MOT").click();
    const answer = page.getByRole("article", { name: "Answer" });
    await expect(answer).toBeVisible();
    const inChat = (await answer.textContent())!;
    await button(page, "Save conversation").click();
    await expect(page.getByTestId("save-conversation")).toContainText("Saved");

    await button(page, "My cars").click();
    const cars = page.getByRole("dialog", { name: "My cars (2)" });
    await expect(cars).toBeVisible();
    // The newest one is first.
    await expect(cars.locator("[data-saved-car]").first()).toContainText("1 saved answer");
    await button(page, "Open, MK15 CLI").click();
    const opened = page.getByRole("dialog", { name: /MK15 CLI/ });
    const conversation = opened.getByRole("region", { name: /^Conversation: Can I rely on it/ });
    await expect(conversation).toContainText(/Asked today, /);
    // The chat draws these figures and the saved answer says them. They are the same.
    for (const figure of ["82,400", "58,900"]) {
      expect(inChat).toContain(figure);
      await expect(conversation).toContainText(figure);
    }
    await conversation.getByRole("button", { name: /^Delete/ }).click();
    await conversation.getByRole("button", { name: "Delete" }).click();
    await expect(conversation).toHaveCount(0);
    await expect(opened).toContainText("No saved answers left here.");

    await opened.getByRole("button", { name: "Check again, MK15 CLI" }).click();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(page.getByRole("article", { name: "Result for MK15 CLI" })).toHaveCount(2);

    await button(page, "My cars").click();
    await expect(cars).not.toContainText("1 saved answer");
    await button(page, "Delete MK15 CLI").click();
    await expect(page.getByRole("group", { name: "Delete MK15 CLI?" })).toContainText(
      "This cannot be undone.",
    );
    await button(page, "Delete").click();
    await expect(page.getByRole("listitem", { name: /^MK15 CLI/ })).toHaveCount(0);
    await expect(page.getByRole("listitem", { name: /^LD21 VWI/ })).toBeFocused();
    await page.keyboard.press("Escape");
    // The chat knows it too.
    await expect(button(page, "Save car, MK15 CLI").last()).toBeVisible();
    await page.reload();
    await button(page, "My cars").click();
    await expect(page.getByRole("dialog", { name: "My cars (1)" })).toBeVisible();
  });
});
