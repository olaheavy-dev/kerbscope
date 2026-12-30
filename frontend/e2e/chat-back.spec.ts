import { type Page, expect, test } from "@playwright/test";

import { car } from "../src/lib/reportCard/testing/cars";

// Back and Forward between the home page and the chat (#526).

const askBox = (page: Page) => page.getByRole("textbox", { name: /question/ });
const home = (page: Page) => page.getByRole("heading", { name: "What do you need help with?" });
const turns = (page: Page) => page.getByTestId("chat-turn");
const path = (page: Page) => new URL(page.url()).pathname;

const ANSWER = {
  runId: "12345678-aaaa-bbbb-cccc-1234567890ab",
  handoff: {
    fromAgent: "Kerbscope Orchestrator",
    toAgent: "Kerbscope MOT & History Analyst",
    toAgentId: "",
    intent: "vehicle-mot-and-history",
    reasonCode: "registration-audit-requested",
  },
  status: "Completed",
  summary: "A trader must sell a car that is of satisfactory quality.",
  effectiveTools: [],
  toolReceipts: [],
  citations: [],
  requiresHumanApproval: false,
  approvalNote: null,
  events: [],
  draftLetter: null,
};

/** Every call to the API, as the page makes it. */
function apiCalls(page: Page) {
  const calls: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/api/v1/")) calls.push(pathname);
  });
  return calls;
}

async function startChat(page: Page) {
  await page.goto("/about");
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Garage quote" }).first().click();
  await expect(turns(page)).toHaveCount(1);
  await expect(page).toHaveURL(/\/chat$/);
}

/** Nothing about the car or the words is in the address, the history or the storage. */
async function expectNothingKept(page: Page) {
  const kept = await page.evaluate(() =>
    JSON.stringify([location.href, history.state, { ...localStorage }, { ...sessionStorage }]),
  );
  expect(kept).not.toMatch(/YP17|faulty|satisfactory/i);
}

test("Back shows home, Forward shows the same chat, and nothing is asked again", async ({
  page,
}) => {
  await page.route("**/api/v1/assistant/stream", (route) => route.fulfill({ json: ANSWER }));
  const calls = apiCalls(page);
  await page.goto("/about");
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const before = await page.evaluate(() => history.length);
  await askBox(page).fill("Can I take a faulty car back?");
  await page.keyboard.press("Enter");
  await expect(turns(page)).toContainText(ANSWER.summary);
  await expect(page).toHaveURL(/\/chat$/);
  await askBox(page).fill("Is it still faulty?");
  await page.keyboard.press("Enter");
  await expect(turns(page)).toHaveCount(2);
  await expect(turns(page).last()).toContainText(ANSWER.summary);
  // One step for the chat, and none for a later question.
  expect(await page.evaluate(() => history.length)).toBe(before + 1);
  await expectNothingKept(page);
  const asked = calls.length;

  await page.goBack();
  await expect(home(page)).toBeVisible();
  await expect(home(page)).toBeFocused();
  await expect(turns(page).first()).toBeHidden();
  expect(path(page)).toBe("/");

  await page.goForward();
  await expect(turns(page).first()).toBeVisible();
  await expect(turns(page)).toHaveCount(2);
  await expect(turns(page).last()).toBeFocused();
  await expect(turns(page).last()).toBeInViewport();
  await expect(home(page)).toBeHidden();
  expect(calls.length).toBe(asked);
  await expectNothingKept(page);
});

test("a question from home goes on with the same chat", async ({ page }) => {
  await startChat(page);
  await page.goBack();
  await expect(home(page)).toBeVisible();
  await page.getByRole("button", { name: "Your rights" }).last().click();
  await expect(turns(page)).toHaveCount(2);
  await expect(turns(page).last()).toBeVisible();
  await expect(page).toHaveURL(/\/chat$/);
  await page.goBack();
  await expect(home(page)).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/about$/);
});

test("Back closes a window first", async ({ page }) => {
  await startChat(page);
  await page.getByRole("button", { name: "Type in the quote" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(turns(page).first()).toBeVisible();
  await expect(page).toHaveURL(/\/chat$/);
  await page.goBack();
  await expect(home(page)).toBeVisible();
});

test("the tour keeps its step", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("button", { name: "Show me around" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  const step = turns(page)
    .getByText(/^Step 2 of/)
    .first();
  await expect(step).toBeVisible();
  await page.goBack();
  await expect(home(page)).toBeVisible();
  await page.goForward();
  await expect(step).toBeVisible();
});

test('"Start again" and closing the tour leave one home step', async ({ page }) => {
  await startChat(page);
  await page.getByRole("button", { name: "Start again" }).click();
  await expect(home(page)).toBeVisible();
  await expect(page).toHaveURL(/:\d+\/$/);
  await page.getByRole("button", { name: "Show me around" }).click();
  await expect(page).toHaveURL(/\/chat$/);
  await page.getByRole("button", { name: "Close the tour" }).click();
  await expect(page).toHaveURL(/:\d+\/$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/about$/);
});

test("an answer on its way arrives, and is asked once", async ({ page }) => {
  let answer = () => {};
  const held = new Promise<void>((done) => (answer = done));
  await page.route("**/api/v1/assistant/stream", async (route) => {
    await held;
    await route.fulfill({ json: ANSWER });
  });
  const calls = apiCalls(page);
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await askBox(page).fill("Can I take a faulty car back?");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/chat$/);
  await page.goBack();
  await expect(home(page)).toBeVisible();
  answer();
  await expect(turns(page)).toContainText(ANSWER.summary);
  await expect(home(page)).toBeVisible();
  await page.goForward();
  await expect(turns(page).getByText(ANSWER.summary)).toBeVisible();
  expect(calls.filter((call) => call.endsWith("/assistant/stream"))).toHaveLength(1);
});

test("a car check on its way does not move the person", async ({ page }) => {
  let answer = () => {};
  const held = new Promise<void>((done) => (answer = done));
  await page.route("**/api/v1/vehicles/audit", async (route) => {
    await held;
    await route.fulfill({ json: car({}) });
  });
  await startChat(page);
  await page.getByRole("button", { name: "Choose a car" }).click();
  await askBox(page).fill("YP17 KRI");
  await page.keyboard.press("Enter");
  await page.goBack();
  await expect(home(page)).toBeVisible();
  answer();
  await expect(turns(page)).toHaveCount(2);
  await expect(home(page)).toBeVisible();
  await expectNothingKept(page);
  await page.goForward();
  await expect(turns(page).last()).toBeVisible();
});

test("the chat is kept over another page", async ({ page }) => {
  await startChat(page);
  await page.getByRole("contentinfo").getByRole("link", { name: "Guides" }).click();
  await expect(page).toHaveURL(/\/guides$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/chat$/);
  await expect(turns(page)).toBeVisible();
  await page.goBack();
  await expect(home(page)).toBeVisible();
});

test("an address of a card, followed from the chat, keeps the chat", async ({ page }) => {
  await startChat(page);
  await page.getByRole("banner").getByRole("link", { name: "Garage quote" }).click();
  await expect(turns(page)).toHaveCount(2);
  await expect(page).toHaveURL(/\/chat$/);
});

test("a reload at the chat's address leaves no step that does nothing", async ({ page }) => {
  await startChat(page);
  await page.reload();
  await expect(home(page)).toBeVisible();
  await expect.poll(() => path(page)).toBe("/");
  await page.goBack();
  await expect(page).toHaveURL(/\/about$/);
});

const CARD_LINKS = [
  { name: "Garage quote", from: "header or footer" },
  { name: "Your rights", from: "header or footer" },
  { name: "Credits", from: "footer" },
];
for (const { name, from } of CARD_LINKS) {
  test(`"${name}" on another page (${from}) adds its card to the kept chat`, async ({ page }) => {
    await startChat(page);
    await page.getByRole("contentinfo").getByRole("link", { name: "Guides" }).click();
    await expect(page).toHaveURL(/\/guides$/);
    await page.getByRole("link", { name }).filter({ visible: true }).first().click();
    await expect(turns(page)).toHaveCount(2);
    await expect(turns(page).last()).toBeVisible();
    await expect(page).toHaveURL(/\/chat$/);
  });
}

test("the button on About adds its card to the kept chat", async ({ page }) => {
  await startChat(page);
  await page.getByRole("contentinfo").getByRole("link", { name: "Guides" }).click();
  await page.getByRole("banner").getByRole("link", { name: "Kerbscope" }).click();
  await page.getByRole("button", { name: "Back to your chat" }).click();
  await page.goto("/about");
  await page.getByRole("link", { name: "Check a garage quote" }).click();
  await expect(turns(page).last()).toBeVisible();
  await expect(page).toHaveURL(/\/chat$/);
});

test('"Back to your chat" is on home while a conversation is hidden', async ({ page }) => {
  let answer = () => {};
  const held = new Promise<void>((done) => (answer = done));
  await page.route("**/api/v1/assistant/stream", async (route) => {
    await held;
    await route.fulfill({ json: ANSWER });
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const back = page.getByRole("button", { name: "Back to your chat" });
  await expect(back).toHaveCount(0);
  await askBox(page).fill("Can I take a faulty car back?");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/chat$/);
  await page.goBack();
  // Also while the answer is on its way.
  await expect(back).toBeEnabled();
  expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await back.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/chat$/);
  await expect(turns(page)).toBeFocused();
  answer();
  await expect(turns(page)).toContainText(ANSWER.summary);
  await page.goBack();
  await expect(home(page)).toBeVisible();
});

test("the footer's link in the chat shows home, with no extra step", async ({ page }) => {
  await startChat(page);
  const link = page.getByRole("contentinfo").getByRole("link", { name: "Check a car" });
  await link.click();
  await expect(home(page)).toBeVisible();
  await expect(page).toHaveURL(/:\d+\/$/);
  // Pressed again at home, then Forward and Back: home again, not the chat.
  await link.click();
  await page.getByRole("button", { name: "Back to your chat" }).click();
  await page.goBack();
  await expect(home(page)).toBeVisible();
  await page.goForward();
  await expect(turns(page)).toBeVisible();
  await page.goBack();
  await expect(home(page)).toBeVisible();
});

test("the finance card goes with Back and Forward, and Start again, as the others do", async ({
  page,
}) => {
  const finance = () => page.getByRole("button", { name: "Finance offer" });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await finance().click();
  await expect(page).toHaveURL(/\/chat$/);
  await expect(turns(page)).toHaveCount(1);
  await page.goBack();
  await expect(home(page)).toBeVisible();
  // Pressed on home while the chat is hidden: the chat shows, with one more card.
  await finance().click();
  await expect(page).toHaveURL(/\/chat$/);
  await expect(turns(page)).toHaveCount(2);
  await page.goBack();
  await expect(home(page)).toBeVisible();
  await page.goForward();
  await expect(turns(page).first()).toBeVisible();
  await page.getByRole("button", { name: "Start again" }).click();
  await expect(home(page)).toBeVisible();
  await expect(page).toHaveURL(/:\d+\/$/);
  await finance().click();
  await expect(page).toHaveURL(/\/chat$/);
  await expect(turns(page)).toHaveCount(1);
});

test('a card opened at once after "Start again" shows, with its own step', async ({ page }) => {
  await startChat(page);
  // Both presses before the browser has taken its step back.
  await page.evaluate(async () => {
    const press = (words: string) =>
      [...document.querySelectorAll("button")]
        .find((button) => button.textContent?.trim().endsWith(words))!
        .click();
    press("Start again");
    await new Promise<void>((done) => queueMicrotask(done));
    press("Your rights");
  });
  await expect(turns(page)).toHaveCount(1);
  await expect(turns(page)).toBeVisible();
  await expect(page).toHaveURL(/\/chat$/);
  await page.goBack();
  await expect(home(page)).toBeVisible();
});

test("a direct visit to /chat#quote opens the card", async ({ page }) => {
  await page.goto("/chat#quote");
  await expect(page.getByRole("article", { name: "Garage quote" })).toBeVisible();
  await expect(page).toHaveURL(/\/chat$/);
});

test("a direct visit to /chat shows the home page", async ({ page }) => {
  const errors: Error[] = [];
  page.on("pageerror", (error) => errors.push(error));
  await page.goto("/chat");
  await expect(home(page)).toBeVisible();
  await expect.poll(() => path(page)).toBe("/");
  expect(errors).toEqual([]);
});

const GUIDE_PATH = "/guides/is-my-garage-bill-right";
const fromGuide = async (page: Page) => {
  await page.getByRole("link", { name: "Open the quote check" }).click();
  await expect(page).toHaveURL(/\/chat$/);
};

test("from a guide, one Back returns to the guide, and Forward to the chat", async ({ page }) => {
  await page.goto(GUIDE_PATH);
  await fromGuide(page);
  await expect(turns(page)).toHaveCount(1);
  await page.goBack();
  await expect(page).toHaveURL(/bill-right$/);
  await page.goForward();
  await expect(turns(page)).toBeVisible();
  await expect(turns(page)).toHaveCount(1);
});

test("with a kept chat, a guide's button adds its card, and Back returns to the guide", async ({
  page,
}) => {
  await startChat(page);
  await page.getByRole("contentinfo").getByRole("link", { name: "Guides" }).click();
  await page.locator(`a[href="${GUIDE_PATH}"]`).first().click();
  await expect(page).toHaveURL(/bill-right$/);
  await fromGuide(page);
  await expect(turns(page)).toHaveCount(2);
  await page.goBack();
  await expect(page).toHaveURL(/bill-right$/);
  await page.goForward();
  await expect(turns(page).last()).toBeVisible();
  await expect(turns(page)).toHaveCount(2);
});

test('"Start again" after a guide shows home, and Back returns to the guide', async ({ page }) => {
  await page.goto(GUIDE_PATH);
  await fromGuide(page);
  await page.getByRole("button", { name: "Start again" }).click();
  await expect(home(page)).toBeVisible();
  await expect(page).toHaveURL(/:\d+\/$/);
  await page.goBack();
  await expect(page).toHaveURL(/bill-right$/);
});

test("a reload after a guide shows home, and Back returns to the guide", async ({ page }) => {
  await page.goto(GUIDE_PATH);
  await fromGuide(page);
  await page.reload();
  await expect(home(page)).toBeVisible();
  await expect(page).toHaveURL(/:\d+\/$/);
  await page.goBack();
  await expect(page).toHaveURL(/bill-right$/);
});

test("after a guide, Back closes a window first, and then returns to the guide", async ({
  page,
}) => {
  await page.goto(GUIDE_PATH);
  await fromGuide(page);
  await page.getByRole("button", { name: "Type in the quote" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(turns(page)).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/bill-right$/);
});

test("a card's address typed on the home page keeps the home step below", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => void (window.location.hash = "quote"));
  await expect(page).toHaveURL(/\/chat$/);
  await expect(turns(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Start again" }).click();
  await expect(home(page)).toBeVisible();
  await expect(page).toHaveURL(/:\d+\/$/);
});

test('the header\'s "Garage quote" on the home page adds no second home step', async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("banner").getByRole("link", { name: "Garage quote" }).click();
  await expect(page).toHaveURL(/\/chat$/);
  const paths = await page.evaluate(() =>
    (window as unknown as { navigation: { entries(): { url: string }[] } }).navigation
      .entries()
      .map(({ url }) => new URL(url).pathname),
  );
  expect(paths.slice(-2)).toEqual(["/", "/chat"]);
  expect(paths.filter((each) => each === "/")).toHaveLength(1);
});

// /#pricing is a section of the home page and no card: it opens nothing and takes no step.
test("a link to a section of home, followed from the chat, shows it and keeps the chat", async ({
  page,
}) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  // No page links to it yet, so the test follows it as a link does. It does so as soon as the chat has its
  // step, before Next.js has drawn that step: the view must still follow the address.
  await page.evaluate(async () => {
    document.querySelector<HTMLButtonElement>('button[aria-label="Garage quote"]')!.click();
    while (location.pathname !== "/chat") await Promise.resolve();
    (window as unknown as { next: { router: { push(to: string): void } } }).next.router.push(
      "/#pricing",
    );
  });
  await expect(page).toHaveURL(/\/#pricing$/);
  await expect(page.locator("#pricing")).toBeInViewport();
  await expect(turns(page)).toHaveCount(1);
  await expect(turns(page)).toBeHidden();
  await expect(page.getByRole("button", { name: "Back to your chat" })).toBeAttached();
  await page.goBack();
  await expect(turns(page)).toBeVisible();
  await page.goForward();
  await expect(page.locator("#pricing")).toBeInViewport();
  await page.getByRole("button", { name: "Back to your chat" }).click();
  await expect(turns(page)).toBeVisible();
  await expect(turns(page)).toHaveCount(1);
});

// An address that is typed loads the page afresh, as a reload does, so the chat starts again.
test("/pricing typed after a chat shows that section, with no card", async ({ page }) => {
  await startChat(page);
  await page.goto("/pricing");
  await expect(page).toHaveURL(/\/#pricing$/);
  await expect(page.locator("#pricing")).toBeInViewport();
  await expect(turns(page)).toHaveCount(0);
});
