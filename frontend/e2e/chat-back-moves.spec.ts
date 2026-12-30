import { type Page, expect, test } from "@playwright/test";

// The same few moves in many orders (#526). After each one:
// the view matches the address, a press on a card's link adds its card, the chat never has two steps in a row,
// and no question is sent twice. The orders come from a fixed seed, so a failure can be run again.

const ANSWER = {
  runId: "12345678-aaaa-bbbb-cccc-1234567890ab",
  handoff: { fromAgent: "a", toAgent: "b", toAgentId: "", intent: "c", reasonCode: "d" },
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

const MOVES = [
  "ask",
  "card",
  "finance",
  "guide",
  "window",
  "back",
  "forward",
  "footer",
  "elsewhere",
  "again",
  "reload",
] as const;
type Move = (typeof MOVES)[number];

function orders(seed: number, length: number): Move[] {
  let state = seed;
  return Array.from({ length }, () => {
    // A linear congruential step: enough to mix the moves.
    state = (state * 1103515245 + 12345) % 2147483648;
    return MOVES[Math.floor((state / 2147483648) * MOVES.length)]!;
  });
}

const turns = (page: Page) => page.getByTestId("chat-turn");

/** What is wrong with the view for this address, or nothing. */
const wrong = (page: Page) =>
  page.evaluate(() => {
    const shown = [...document.querySelectorAll('[data-testid="chat-turn"]')].some(
      (turn) => (turn as HTMLElement).offsetParent !== null,
    );
    const home = [...document.querySelectorAll("h1")].some(
      (heading) =>
        heading.offsetParent !== null && heading.textContent === "What do you need help with?",
    );
    const { pathname } = location;
    if (pathname === "/chat") return shown && !home ? "" : "/chat without the chat";
    if (pathname === "/") return home && !shown ? "" : "/ without the home page";
    return "";
  });

/** The addresses of the history's steps up to the one that is shown, where the browser says them. */
const steps = (page: Page) =>
  page.evaluate(() => {
    const { navigation } = window as unknown as {
      navigation: { entries(): { url: string | null }[]; currentEntry: { index: number } };
    };
    // Ahead of it can be the step of a window that was closed with Back, at the chat's address too.
    const behind = navigation.entries().slice(0, navigation.currentEntry.index + 1);
    // A step from before a reload may keep its address to itself.
    return behind.map(({ url }) => (url ? new URL(url).pathname : "?"));
  });

for (let seed = 1; seed <= 12; seed++) {
  test(`moves in order ${seed} keep the view and the address together`, async ({ page }) => {
    test.setTimeout(60_000);
    const sent: string[] = [];
    await page.route("**/api/v1/assistant/stream", (route) => {
      sent.push((route.request().postDataJSON() as { message: string }).message);
      return route.fulfill({ json: ANSWER });
    });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    const done: Move[] = [];
    let cards = 0;
    for (const move of orders(seed, 14)) {
      const can = await page.evaluate(() => {
        const { navigation } = window as unknown as {
          navigation: { canGoBack: boolean; canGoForward: boolean };
        };
        return { back: navigation.canGoBack, forward: navigation.canGoForward };
      });
      const path = new URL(page.url()).pathname;
      const onChatPage = path === "/" || path === "/chat";
      const again = page.getByRole("button", { name: "Start again" });
      const inWindow = page.getByRole("button", { name: /^(Type in|Go on with) the quote$/ });
      // Where the person is before a move that takes them on.
      let from = path;
      if (move === "ask" && onChatPage) {
        await page.getByRole("textbox", { name: /question/ }).fill(`Question ${done.length}?`);
        await page.keyboard.press("Enter");
        cards += 1;
        await expect(page).toHaveURL(/\/chat$/);
        // The next question is taken only after this answer.
        await expect(turns(page).last()).toContainText(ANSWER.summary);
      } else if (move === "card") {
        const link = page.getByRole("contentinfo").getByRole("link", { name: "Garage quote" });
        await link.click();
        // The next move comes after the page has arrived: a Back before that stops it, as it should.
        await expect(page).toHaveURL(/\/chat$/);
        cards += 1;
      } else if (move === "finance" && onChatPage) {
        // The home page and the chat have the button, and no other page. It has no link of its own.
        await page.getByRole("button", { name: "Finance offer" }).click();
        await expect(page).toHaveURL(/\/chat$/);
        cards += 1;
      } else if (move === "guide") {
        // A guide's button opens the card. The guide is where the person was last.
        await page.getByRole("contentinfo").getByRole("link", { name: "Guides" }).click();
        await expect(page).toHaveURL(/\/guides$/);
        await page.locator('a[href="/guides/is-my-garage-bill-right"]').first().click();
        await expect(page).toHaveURL(/bill-right$/);
        from = new URL(page.url()).pathname;
        await page.getByRole("link", { name: "Open the quote check" }).click();
        await expect(page).toHaveURL(/\/chat$/);
        cards += 1;
      } else if (move === "window" && (await inWindow.first().isVisible())) {
        await inWindow.first().click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await page.goBack();
        await expect(page.getByRole("dialog")).toBeHidden();
      } else if (move === "back" && can.back) await page.goBack();
      else if (move === "forward" && can.forward) await page.goForward();
      else if (move === "footer") {
        await page.getByRole("contentinfo").getByRole("link", { name: "Check a car" }).click();
        await expect(page).toHaveURL(/:\d+\/$/);
      } else if (move === "elsewhere") {
        await page.getByRole("contentinfo").getByRole("link", { name: "Guides" }).click();
        await expect(page).toHaveURL(/\/guides$/);
      } else if (move === "again" && (await again.isVisible())) {
        await again.click();
        await expect(page).toHaveURL(/:\d+\/$/);
        cards = 0;
      } else if (move === "reload") {
        await page.reload();
        await page.waitForLoadState("networkidle");
        cards = 0;
      } else continue;
      done.push(move);
      const after = `after ${done.join(", ")}`;
      await expect.poll(() => wrong(page), { message: after }).toBe("");
      // The conversation is in the page, shown or hidden, with each card that was asked for.
      const at = new URL(page.url()).pathname;
      if (!at.startsWith("/guides")) {
        await expect(turns(page), after).toHaveCount(cards);
      }
      expect((await steps(page)).join(" "), after).not.toContain("/chat /chat");
      // Back always shows the page that the person saw last.
      if (["ask", "card", "finance", "guide", "elsewhere"].includes(move) && at !== from) {
        await page.goBack();
        await expect.poll(() => new URL(page.url()).pathname, { message: after }).toBe(from);
        await expect.poll(() => wrong(page), { message: after }).toBe("");
        await page.goForward();
        await expect.poll(() => new URL(page.url()).pathname, { message: after }).toBe(at);
        await expect.poll(() => wrong(page), { message: after }).toBe("");
      }
    }
    expect(new Set(sent).size, "a question sent twice").toBe(sent.length);
  });
}
