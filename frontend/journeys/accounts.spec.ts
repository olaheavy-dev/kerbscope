import { expect, test } from "@playwright/test";

import { originFor, ports } from "../browser-ports";
import { send, startWeb } from "../own-servers";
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
