import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import { atEachSize, expectNoSidewaysScroll } from "./drawings";
import {
  answer,
  CLIO,
  FIESTA,
  GOLF,
  listed,
  ONLY_ANSWERS,
  type Site,
  startSavedSite,
  whoIs,
} from "./saved-cars";

// Saving in the chat, and My cars (#586). The other specs run with sign-in off, and hold that no page changed.

const PERSON = "alex@example.com";
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
let site: Site;

test.beforeEach(async ({ page, browserName }) => {
  // Safari takes a secure cookie only over https, and these tests have none (sign-in.spec.ts).
  test.skip(browserName === "webkit" && !/not signed in/.test(test.info().title), "no https");
  site = await startSavedSite();
  await page.clock.setFixedTime(new Date("2026-12-31T12:00:00Z"));
});
test.afterEach(() => {
  // Whatever a test did: nothing about the person or the car in the server's log or in its traces.
  const said = site?.stop() ?? "";
  expect(said).not.toMatch(
    /(@|%40)example|session_token|00000000-0000|YP17|LD21|MK15|made-up|#chat|#signed-in/i,
  );
  // How a token starts, with these capitals. The traces have times in bytes, and those can spell "eYj".
  expect(said).not.toMatch(/eyJ[\w-]/);
});

const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
const myCars = (page: Page) => page.getByRole("dialog", { name: /^My cars/ });
const cards = (page: Page) => page.locator("[data-saved-car]");

/** Leaves the sign-in page, and opens the link from the email in this tab. */
async function finishSignIn(page: Page, person = PERSON, send = "Send sign-in link") {
  await page.getByLabel("Email address").fill(person);
  await button(page, send).click();
  await expect(page.getByText("Check your email")).toBeVisible();
  await page.goto(site.neon.emails.at(-1)!.link);
}
async function signIn(page: Page, person = PERSON) {
  await page.goto(`${site.origin}/sign-in`);
  await finishSignIn(page, person);
  await page.waitForURL(`${site.origin}/`);
}
async function check(page: Page) {
  await page.getByLabel(/number plate$/).fill("YP17 KRI");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("article", { name: "Result for YP17 KRI" })).toBeVisible();
  // The page moves to the answer just after it shows it, and not when a card already has the focus.
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
}
async function ask(page: Page, text: string) {
  const before = await page.getByTestId("chat-turn").count();
  await page.getByLabel(/number plate$/).fill(text);
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("chat-turn")).toHaveCount(before + 1);
  await expect(page.getByTestId("chat-turn").last()).toContainText("satisfactory quality");
}
async function openMyCars(page: Page, cars: object[] = [FIESTA, GOLF, CLIO]) {
  site.state.cars = cars as typeof site.state.cars;
  await signIn(page);
  await button(page, "My cars").click();
  await expect(myCars(page)).toBeVisible();
}

const waiting = (page: Page) => page.evaluate(() => sessionStorage.length);
/** To the sign-in page from the box of "Save car", so the chat waits. */
async function leaveFromBox(page: Page) {
  await button(page, "Save car, YP17 KRI").click();
  await page.getByRole("group", { name: "Sign in to save this car" }).getByRole("link").click();
  await expect(page.getByLabel("Email address")).toBeVisible();
}

/** Accessible, big enough to press, nothing sideways, and the picture. */
async function look(page: Page, name: string) {
  // A notice that still fades in has pale letters.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((each) => each instanceof CSSTransition)
        .map((each) => each.finished.catch(() => {})),
    ),
  );
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(
    violations.flatMap(({ id, nodes }) => nodes.map(({ html }) => `${id}: ${html}`)),
    name,
  ).toEqual([]);
  for (const target of await page
    .locator("dialog[open] :is(button, a), [data-saving] :is(button, a), header :is(button, a)")
    .all())
    if (await target.isVisible()) {
      const { width, height } = (await target.boundingBox())!;
      expect(Math.min(width, height), await target.innerText()).toBeGreaterThanOrEqual(44);
    }
  await expectNoSidewaysScroll(page, name);
  await expect(page).toHaveScreenshot(`${name}.png`);
}

/** Nothing in the open window is cut off at its side, at any width, also with text of double the size. */
async function expectFits(page: Page) {
  await atEachSize(page, async (at) => {
    await expectNoSidewaysScroll(page, at);
    const cut = await page.evaluate(() => {
      const shown = [...document.querySelectorAll("dialog[open]")].at(-1) ?? document.body;
      const { left, right } = shown.getBoundingClientRect();
      return [...shown.querySelectorAll("button, a, p, h2, h3, li, img")]
        .filter((part) => part.checkVisibility({ visibilityProperty: true }))
        .filter((part) => !part.closest(".sr-only"))
        .filter((part) => {
          const box = part.getBoundingClientRect();
          return box.width > 0 && (box.left < left - 1 || box.right > right + 1);
        })
        .map((part) => `${part.tagName} ${part.textContent?.slice(0, 40)}`);
    });
    expect(cut, at).toEqual([]);
  });
}

test("a person who is not signed in gets a small box, and the way to sign in", async ({ page }) => {
  await page.goto(site.origin);
  await check(page);
  const save = button(page, "Save car, YP17 KRI");
  await save.click();
  const box = page.getByRole("group", { name: "Sign in to save this car" });
  await expect(box).toBeFocused();
  await expect(box).toContainText("Find it again on any device. No password needed.");
  await look(page, "sign-in-box");
  await expectFits(page);
  await page.keyboard.press("Escape");
  await expect(box).toHaveCount(0);
  await expect(save).toBeFocused();
  await save.click();
  await box.getByRole("link", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sign in to save cars");
  // No number plate in an address, only the id of the chat that waits, in the part that no server gets.
  expect(page.url().replace(/[0-9a-f-]{36}$/, "")).toBe(`${site.origin}/sign-in#chat=`);
  // Only a finished sign-in brings the chat back. Anybody can open this address.
  await page.goto(site.origin);
  await expect(page.getByLabel(/number plate$/)).toBeVisible();
  await expect.poll(() => page.evaluate(() => sessionStorage.length)).toBe(0);
  await expect(page.getByTestId("chat-turn")).toHaveCount(0);
  expect(site.state.cars).toEqual([]);
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
});

test("after the sign-in the same chat is there, and the car is saved", async ({ page }) => {
  await page.goto(site.origin);
  await check(page);
  await ask(page, "What if it is faulty?");
  await leaveFromBox(page);
  await finishSignIn(page);
  await expect(button(page, "Saved, YP17 KRI")).toBeVisible();
  await expect(page.getByTestId("saved-notice")).toContainText("Saved to My cars");
  await expect(page.getByRole("article", { name: "Result for YP17 KRI" })).toBeInViewport();
  await expect(page.getByTestId("chat-turn")).toHaveCount(2);
  await look(page, "saved-car");
  expect(site.callsTo("save-car")).toHaveLength(1);
  expect(site.callsTo("save-car")[0]!.token).toMatch(/^Bearer /);
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
  // A second load has nothing to come back to.
  await page.goto(site.origin);
  await expect(page.getByTestId("chat-turn")).toHaveCount(0);

  await check(page);
  await button(page, "Save car, YP17 KRI").click();
  const view = page.getByTestId("saved-notice").getByRole("button", { name: "View" });
  // The ring has the colour of the words, which can be read on the notice.
  await view.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(view).toBeFocused();
  const [ring, words] = await view.evaluate((each) => {
    const { outlineColor, outlineStyle, color } = getComputedStyle(each);
    return [`${outlineStyle} ${outlineColor}`, `solid ${color}`];
  });
  expect(ring).toBe(words);
  await view.click();
  await expect(cards(page)).toHaveCount(1);
  // What is deleted there is not "Saved" here.
  await button(page, "Delete YP17 KRI").click();
  await button(page, "Delete").click();
  await expect(page.getByText("No saved cars yet")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(button(page, "Save car, YP17 KRI")).toBeVisible();
  await expect(button(page, "My cars")).toBeFocused();
});

test("an email link that opens a new tab gets the chat of the first one", async ({ page }) => {
  await page.goto(site.origin);
  await check(page);
  await button(page, "Save car, YP17 KRI").click();
  await page.getByRole("group", { name: "Sign in to save this car" }).getByRole("link").click();
  await page.getByLabel("Email address").fill(PERSON);
  await button(page, "Send sign-in link").click();
  await expect(page.getByText("Check your email")).toBeVisible();
  const other = await page.context().newPage();
  await other.clock.setFixedTime(new Date("2026-12-31T12:00:00Z"));
  await other.goto(site.neon.emails.at(-1)!.link);
  await expect(button(other, "Saved, YP17 KRI")).toBeVisible();
  expect(site.callsTo("save-car")).toHaveLength(1);
  // The first tab gave it away.
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
});

test("not signed in: the box is whole and clear of the question box, at 320 px with large text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto(site.origin);
  await check(page);
  await ask(page, "What if it is faulty?");
  await page.addStyleTag({ content: "html { font-size: 200% }" });
  for (const [name, title] of [
    ["Save car, YP17 KRI", "Sign in to save this car"],
    ["Save conversation", "Sign in to save this conversation"],
  ] as const) {
    await button(page, name).click();
    const box = page.getByRole("group", { name: title });
    await expect(box).toBeFocused();
    const at = (await box.boundingBox())!;
    const bar = (await page.getByRole("region", { name: "Question box" }).boundingBox())!;
    expect(at.x, name).toBeGreaterThanOrEqual(0);
    expect(at.x + at.width, name).toBeLessThanOrEqual(320);
    // The title can always be read, and nothing of the box lies over the question box.
    const heading = (await box.getByText(title).boundingBox())!;
    expect(heading.y, name).toBeGreaterThanOrEqual(0);
    expect(heading.y + heading.height, name).toBeLessThanOrEqual(bar.y);
    await page.keyboard.press("Escape");
  }
});

test("a conversation is saved, and what this page made itself is named", async ({ page }) => {
  await signIn(page);
  await check(page);
  await ask(page, "What if it is faulty?");
  await button(page, "Similar cars").click();
  const save = page.getByTestId("save-conversation");
  await expect(save).toContainText("Not included: similar cars.");
  await button(page, "Save conversation").click();
  await expect(save).toContainText("Saved");
  await expect(save).toContainText("Not included: similar cars.");
  await save.scrollIntoViewIfNeeded();
  await look(page, "saved-conversation");
  await expectFits(page);
  expect(site.callsTo("save-conversation")[0]!.body.answers).toHaveLength(1);
});

test("a chat waits only on the sign-in page that it was left for", async ({ page }) => {
  const leave = async () => {
    await page.goto(site.origin);
    await check(page);
    await leaveFromBox(page);
    expect(await waiting(page)).toBe(1);
  };
  // The same page, loaded again.
  await leave();
  await page.reload();
  await expect(page.getByLabel("Email address")).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(await waiting(page)).toBe(1);
  // Opened by hand.
  await page.goto("about:blank");
  await page.goto(`${site.origin}/sign-in`);
  await expect.poll(() => waiting(page)).toBe(0);
  // From the header of another page.
  await leave();
  await page.goto(`${site.origin}/guides`);
  await page.locator("[data-account]").getByRole("link", { name: "Sign in" }).click();
  await expect(page.getByLabel("Email address")).toBeVisible();
  await expect.poll(() => waiting(page)).toBe(0);
  // Back to the chat, and Forward.
  await leave();
  await page.goBack();
  await page.waitForURL(`${site.origin}/`);
  await expect.poll(() => waiting(page)).toBe(0);
  // Two steps, because Back goes over the chat's own step too (src/lib/chat/useChatStep.ts).
  await page.evaluate(() => history.go(2));
  await expect(page.getByLabel("Email address")).toBeVisible();
  expect(await waiting(page)).toBe(0);
  // A sign-in that worked.
  await leave();
  await finishSignIn(page);
  await page.waitForURL(`${site.origin}/`);
  await expect(button(page, "Saved, YP17 KRI")).toBeVisible();
  // A sign-in that did not work, and another try. The page has read its address when "#chat" is there.
  const leaveAndFail = async (person: string) => {
    await page.context().clearCookies();
    await leave();
    await page.getByLabel("Email address").fill(person);
    await button(page, "Send sign-in link").click();
    await expect(page.getByText("Check your email")).toBeVisible();
    await page.context().clearCookies();
    await page.goto(site.neon.emails.at(-1)!.link);
    await page.waitForURL(/\/sign-in\?state=.*#chat=/);
    expect(await waiting(page)).toBe(1);
  };
  await leaveAndFail(PERSON);
  await finishSignIn(page, PERSON, "Send a new link");
  await expect(button(page, "Saved, YP17 KRI")).toBeVisible();
  // Loaded again after that, the page no longer knows that the same person is there, so the chat does not come back.
  // Another address, because one gets three emails an hour.
  const other = "robin@example.com";
  const saves = site.callsTo("save-car").length;
  await leaveAndFail(other);
  await page.reload();
  await finishSignIn(page, other, "Send a new link");
  await expect(button(page, `Account, ${other}`)).toBeVisible();
  await expect.poll(() => waiting(page)).toBe(0);
  await expect(page.getByTestId("chat-turn")).toHaveCount(0);
  expect(site.callsTo("save-car")).toHaveLength(saves);
});

test("a sign-in page in a new tab takes no chat, and the chat stays open", async ({ page }) => {
  await page.goto(site.origin);
  await check(page);
  await button(page, "Save car, YP17 KRI").click();
  const link = page.getByRole("group", { name: "Sign in to save this car" }).getByRole("link");
  for (const press of [
    () => link.click({ button: "middle" }),
    () => link.click({ modifiers: ["ControlOrMeta"] }),
  ]) {
    const [tab] = await Promise.all([page.context().waitForEvent("page"), press()]);
    await expect(tab.getByLabel("Email address")).toBeVisible();
    expect(tab.url()).toBe(`${site.origin}/sign-in`);
    expect(await waiting(tab)).toBe(0);
    expect(await waiting(page)).toBe(0);
    await tab.close();
  }
  await expect(page.getByTestId("chat-turn")).toHaveCount(1);
});

test("a short answer that a browser sends is dropped", async ({ page }) => {
  await signIn(page);
  const status = await page.evaluate(async () => {
    const { account } = await (await fetch("/api/auth/account", { method: "POST" })).json();
    const reply = await fetch("/api/v1/cases/save-car", {
      method: "POST",
      headers: { "content-type": "application/json", "x-kerbscope-account": account },
      body: JSON.stringify({
        registrationNumber: "YP17 KRI",
        shortAnswer: { code: "clear", count: 99 },
      }),
    });
    return reply.status;
  });
  expect(status).toBe(200);
  const { body } = site.callsTo("save-car")[0]!;
  expect(body.shortAnswer).not.toEqual({ code: "clear", count: 99 });
});

test("another website cannot save or delete for a person", async ({ page }) => {
  await signIn(page);
  await page.route("http://evil.example/", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><title>x</title>" }),
  );
  await page.goto("http://evil.example/");
  const paths = ["save-car", "delete-car", "save-conversation", "delete-conversation", "open-car"];
  for (const path of [...paths, "list"])
    await page.evaluate(
      ([address, method]) =>
        fetch(address!, {
          method,
          mode: "no-cors",
          credentials: "include",
          body: method === "POST" ? '{"registrationNumber":"YP17KRI"}' : undefined,
        }).catch(() => null),
      [`${site.origin}/api/v1/cases/${path}`, path === "list" ? "GET" : "POST"],
    );
  // A form, for which a browser asks nobody first.
  const answered = page.waitForResponse(`${site.origin}/api/v1/cases/delete-car`);
  await page.evaluate((action) => {
    const form = Object.assign(document.createElement("form"), {
      method: "POST",
      action,
      enctype: "text/plain",
    });
    document.body.append(form);
    form.submit();
  }, `${site.origin}/api/v1/cases/delete-car`);
  expect((await answered).status()).toBeGreaterThanOrEqual(400);
  for (const path of paths) expect(site.callsTo(path), path).toEqual([]);
  expect(site.state.calls.filter(({ token }) => token)).toEqual([]);
});

test("My cars shows each car, opens over the page, and gives the focus back", async ({ page }) => {
  site.state.general = 2;
  await openMyCars(page);
  await expect(page.getByRole("dialog", { name: "My cars (3)" })).toBeVisible();
  await expect(cards(page).first()).toContainText("MOT until 13 March 2099");
  await expect(cards(page).last()).toContainText("MOT ended on 2 November 2026");
  await look(page, "my-cars");
  await expectFits(page);
  await page.keyboard.press("Escape");
  await expect(myCars(page)).toHaveCount(0);
  await expect(button(page, "My cars")).toBeFocused();
});

test("one car, a car with only answers, and very many cars", async ({ page }) => {
  await openMyCars(page, [ONLY_ANSWERS]);
  await expect(cards(page)).toContainText("Only answers are saved for this car.");
  await look(page, "only-answers");
  await expectFits(page);
  await page.keyboard.press("Escape");
  site.state.hasMore = true;
  site.state.cars = Array.from({ length: 50 }, (_, at) => ({
    ...listed(`YP17KR${at}`, {
      make: "MERCEDES-BENZ",
      model: "SPRINTER 314 PROGRESSIVE CDI",
      bodyArchetype: "van",
      savedAnswers: 12,
    }),
  }));
  await button(page, /^My cars/).click();
  await expect(cards(page)).toHaveCount(50);
  await expect(page.getByText("Only your newest cars are shown here.")).toBeAttached();
  await expectFits(page);
});

test("nothing saved yet leads to the question box", async ({ page }) => {
  await openMyCars(page, []);
  await expect(page.getByText("No saved cars yet")).toBeVisible();
  await look(page, "empty");
  await expectFits(page);
  await button(page, "Check a car").click();
  await expect(myCars(page)).toHaveCount(0);
  await expect(page.getByLabel(/number plate$/)).toBeFocused();
  // From another page too.
  await page.goto(`${site.origin}/about`);
  await button(page, "My cars").click();
  await button(page, "Check a car").click();
  await expect(page).toHaveURL(`${site.origin}/`);
  await expect(page.getByLabel(/number plate$/)).toBeFocused();
});

test("the grey shapes are as high as the cards, so nothing jumps", async ({ page }) => {
  let go = () => {};
  site.state.cars = [FIESTA, GOLF, CLIO];
  await signIn(page);
  // The page behind the window has its own answers by now, or its words would wait too.
  await page.waitForLoadState("networkidle");
  site.state.until = new Promise<void>((done) => (go = done));
  await button(page, "My cars").click();
  await expect(page.getByTestId("cars-loading")).toBeVisible();
  await expect(myCars(page).getByRole("status")).toHaveText("Loading your saved cars.");
  await look(page, "loading");
  const heightOf = async () => (await page.locator("dialog[open]").boundingBox())!;
  const before = await heightOf();
  go();
  await expect(cards(page)).toHaveCount(3);
  const after = await heightOf();
  expect(after.y).toBe(before.y);
  expect(Math.abs(after.height - before.height)).toBeLessThanOrEqual(24);
});

test("what went wrong is told, and the person stays signed in", async ({ page }) => {
  site.state.refuse.list = [503, { detail: "Sign-in is not available right now." }];
  await openMyCars(page);
  await expect(page.getByText("We could not load your saved cars.")).toBeVisible();
  await look(page, "failed");
  await expectFits(page);
  delete site.state.refuse.list;
  await button(page, "Try again").click();
  await expect(cards(page)).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(button(page, `Account, ${PERSON}`)).toBeVisible();
});

test("signed out in another tab", async ({ page }) => {
  await openMyCars(page);
  await page.context().clearCookies();
  await button(page, "Delete YP17 KRI").click();
  await button(page, "Delete").click();
  await expect(page.getByText("You are signed out")).toBeVisible();
  await expect(cards(page)).toHaveCount(0);
  await look(page, "signed-out");
  expect(site.callsTo("delete-car")).toEqual([]);
});

test("a car opens with its answers, and one conversation is deleted", async ({ page }) => {
  await openMyCars(page);
  await button(page, "Open, YP17 KRI").click();
  const opened = page.getByRole("dialog", { name: /YP17 KRI/ });
  await expect(opened.getByRole("region", { name: /^Conversation/ })).toHaveCount(2);
  await look(page, "opened");
  await expectFits(page);
  await opened.getByRole("button", { name: /^Delete the conversation: What should/ }).click();
  const question = opened.getByRole("group", {
    name: "Delete this conversation?",
  });
  await expect(question).toBeFocused();
  // Escape is for the question, and both windows stay.
  await page.keyboard.press("Escape");
  await expect(question).toHaveCount(0);
  const bin = opened.getByRole("button", { name: /^Delete the conversation: What should/ });
  await expect(bin).toBeFocused();
  await bin.click();
  await question.getByRole("button", { name: "Delete" }).click();
  await expect(opened.getByRole("region", { name: /^Conversation/ })).toHaveCount(1);
  await expect(opened.getByRole("region", { name: /^Conversation/ })).toBeFocused();
  await expect(opened.getByRole("region", { name: /^Conversation/ })).toBeInViewport();
  await expect(opened.getByRole("status")).toHaveText("The conversation is deleted.");
  expect(site.callsTo("delete-conversation").map(({ body }) => body)).toEqual([
    { conversationId: "a" },
  ]);
  await page.keyboard.press("Escape");
  await expect(button(page, "Open, YP17 KRI")).toBeFocused();
});

test("delete asks first, in the place of the card, with the keyboard alone", async ({ page }) => {
  await openMyCars(page);
  const card = cards(page).first();
  const before = (await card.boundingBox())!;
  await button(page, "Delete YP17 KRI").focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("group", { name: "Delete YP17 KRI and its 3 saved answers?" }),
  ).toBeFocused();
  await look(page, "delete");
  // The card keeps its size, so nothing moves under the finger.
  expect((await card.boundingBox())!.height).toBeCloseTo(before.height, 0);
  await expectFits(page);
  await page.keyboard.press("Escape");
  await expect(button(page, "Delete YP17 KRI")).toBeFocused();
  await expect(myCars(page)).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(button(page, "Delete")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(cards(page)).toHaveCount(2);
  await expect(cards(page).first()).toBeFocused();
  await expect(cards(page).first()).toContainText("Volkswagen Golf");
});

test("a saved passage has its source, its parts and where it applies", async ({ page }) => {
  await openMyCars(page);
  const place =
    "These rules are for England, Scotland and Wales. Northern Ireland has different MOT rules.";
  site.state.answers = [
    answer("a", "Are the tyres safe?", {
      answer: `DVLA: 2017 FORD FIESTA, tax status Taxed.\nMOT 5.2.3 (Tyre tread depth, cuts, bulges, and cord exposure), Open Government Licence v3.0: Lumps, bulges and tears: A tyre with a lump, a bulge or a tear fails the MOT. Tyre tread: A car's tyres need at least 1.6 mm of tread. ${place}`,
    }),
  ];
  await button(page, "Open, YP17 KRI").click();
  const opened = page.getByRole("dialog", { name: /YP17 KRI/ });
  await expect(opened.getByRole("heading", { name: "Tyre tread", exact: true })).toBeVisible();
  await opened.getByRole("link", { name: "Northern Ireland" }).scrollIntoViewIfNeeded();
  await look(page, "opened-passage");
  await expectFits(page);
});

test("a saved earlier fact does not look like the answer to the new question", async ({ page }) => {
  await openMyCars(page);
  site.state.answers = [
    answer("a", "is that dangerous?", {
      answer:
        "About your earlier question\nOBD P0420 (SAE J2012 / ISO 15031-6 generic OBD-II DTC): Catalyst System Efficiency Below Threshold (Bank 1).\nKerbscope could not find a checked answer to your new question.",
    }),
  ];
  await button(page, "Open, YP17 KRI").click();
  const opened = page.getByRole("dialog", { name: /YP17 KRI/ });
  await expect(opened).toContainText("Kerbscope could not find a checked answer");
  await look(page, "opened-earlier-fact");
  await expectFits(page);
});

test("check again asks for today's records in the chat, from any page", async ({ page }) => {
  await openMyCars(page);
  await button(page, "Check again, YP17 KRI").click();
  await expect(myCars(page)).toHaveCount(0);
  await expect(page.getByRole("article", { name: "Result for YP17 KRI" })).toBeVisible();
  await page.goto(`${site.origin}/guides`);
  await button(page, "My cars").click();
  await button(page, "Open, YP17 KRI").click();
  await page
    .getByRole("dialog", { name: /YP17 KRI/ })
    .getByRole("button", { name: "Check again, YP17 KRI" })
    .click();
  await expect(page.getByRole("article", { name: "Result for YP17 KRI" })).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe("/chat");
  expect(page.url()).not.toMatch(/YP17/);
  expect(site.callsTo("audit")).toHaveLength(2);
});

test.describe("one browser, two people", () => {
  const NEXT = "sam@example.com";
  const LEFT = /YP17|LD21|MK15|alex@|Fiesta|Golf/;
  const callsOf = (person: string) =>
    site.state.calls.filter(({ token }) => whoIs(token) === person).map(({ path }) => path);
  test.beforeEach(() => {
    site.state.carsOf = { [PERSON]: [FIESTA, GOLF], [NEXT]: [CLIO] };
  });

  /** The next person signs in, in another tab, and no word of it reaches the first one. */
  async function nextPersonSignsIn(page: Page) {
    await page.context().clearCookies();
    const other = await page.context().newPage();
    await signIn(other, NEXT);
    return other;
  }
  async function expectNextPersonsPage(page: Page) {
    await expect(button(page, `Account, ${NEXT}`)).toBeVisible();
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(page.locator("body")).not.toContainText(LEFT);
  }

  for (const [what, name] of [
    ["the car", "Save car, YP17 KRI"],
    ["the conversation", "Save conversation"],
    ["the list", "My cars"],
  ] as const)
    test(`an old tab asks nothing about ${what} in the next account`, async ({ page }) => {
      await signIn(page);
      await check(page);
      await ask(page, "What if it is faulty?");
      await nextPersonSignsIn(page);
      await button(page, name).click();
      await expectNextPersonsPage(page);
      expect(callsOf(NEXT)).toEqual([]);
    });

  test("an old list deletes nothing of the next person", async ({ page }) => {
    await signIn(page);
    await button(page, "My cars").click();
    await expect(cards(page)).toHaveCount(2);
    await nextPersonSignsIn(page);
    await button(page, "Delete YP17 KRI").click();
    await button(page, "Delete").click();
    await expectNextPersonsPage(page);
    expect(callsOf(NEXT)).toEqual([]);
    // And the new page works for them.
    await button(page, "My cars").click();
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText("Renault Clio");
  });

  test("a page that opened before anybody signed in asks before it saves", async ({ page }) => {
    await page.goto(site.origin);
    await check(page);
    await nextPersonSignsIn(page);
    await button(page, "Save car, YP17 KRI").click();
    await expect(page.getByText(/^Someone is now signed in on this browser\./)).toBeVisible();
    await expect(button(page, `Account, ${NEXT}`)).toBeVisible();
    expect(callsOf(NEXT)).toEqual([]);
    await button(page, "Save car, YP17 KRI").click();
    await expect(button(page, "Saved, YP17 KRI")).toBeVisible();
  });

  test("a chat that waits never comes to somebody else", async ({ page }) => {
    const leave = async () => {
      await page.goto(site.origin);
      await check(page);
      await leaveFromBox(page);
    };
    // The first person asked for a link and left. The next one asks for their own in the same tab.
    await leave();
    await page.getByLabel("Email address").fill(PERSON);
    await button(page, "Send sign-in link").click();
    await button(page, "Send a new link").click();
    await finishSignIn(page, NEXT);
    await expectNextPersonsPage(page);
    // The first person came back by hand, so nothing waits any more.
    await page.context().clearCookies();
    await leave();
    await page.goto(`${site.origin}/guides`);
    await signIn(page, NEXT);
    await expectNextPersonsPage(page);
    // A tab waits, and the next person finishes a sign-in of their own in another.
    await page.context().clearCookies();
    await leave();
    const other = await page.context().newPage();
    await signIn(other, NEXT);
    await expectNextPersonsPage(other);
    expect(site.callsTo("save-car")).toEqual([]);
  });

  test("a chat that a page had no time to remove never comes to somebody else", async ({
    page,
  }) => {
    await page.goto(site.origin);
    await check(page);
    await leaveFromBox(page);
    // The first person goes on to a page whose own code never starts, so nothing there can remove the chat.
    const scripts = /\/_next\/static\/.*\.js/;
    await page.route(scripts, () => {});
    await page.goto(`${site.origin}/guides`, { waitUntil: "commit" });
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await waiting(page)).toBe(1);
    await page.unroute(scripts);
    await signIn(page, NEXT);
    await expectNextPersonsPage(page);
    expect(await waiting(page)).toBe(0);
    expect(site.callsTo("save-car")).toEqual([]);
  });

  test("a chat from an account does not go to another account", async ({ page }) => {
    await signIn(page);
    await check(page);
    await page.context().clearCookies();
    await button(page, "Save car, YP17 KRI").click();
    await page.getByRole("group", { name: "Sign in to save this car" }).getByRole("link").click();
    await finishSignIn(page, NEXT);
    await expectNextPersonsPage(page);
    expect(callsOf(NEXT)).toEqual([]);
  });

  test("two chats wait in two tabs, and each link brings its own", async ({ page }) => {
    const second = await page.context().newPage();
    for (const tab of [page, second]) {
      await tab.goto(site.origin);
      await check(tab);
      if (tab === second) await ask(tab, "What if it is faulty?");
      await button(tab, "Save car, YP17 KRI").click();
      await tab.getByRole("group", { name: "Sign in to save this car" }).getByRole("link").click();
      await expect(tab.getByLabel("Email address")).toBeVisible();
    }
    await second.getByLabel("Email address").fill(PERSON);
    await button(second, "Send sign-in link").click();
    await expect(second.getByText("Check your email")).toBeVisible();
    const link = await page.context().newPage();
    await link.goto(site.neon.emails.at(-1)!.link);
    await expect(button(link, "Saved, YP17 KRI")).toBeVisible();
    await expect(link.getByTestId("chat-turn")).toHaveCount(2);
    expect(await second.evaluate(() => sessionStorage.length)).toBe(0);
    expect(await page.evaluate(() => sessionStorage.length)).toBe(1);
  });

  test("everything that the first person saved is gone after they sign out", async ({ page }) => {
    // Another tab of the same person, with their list open.
    const old = await page.context().newPage();
    await signIn(old);
    await button(old, "My cars").click();
    await expect(cards(old)).toHaveCount(2);

    await page.goto(site.origin);
    await check(page);
    await ask(page, "What if it is faulty?");
    await button(page, "Save car, YP17 KRI").click();
    await button(page, "Save conversation").click();
    await expect(button(page, "Saved, YP17 KRI")).toBeVisible();
    await button(page, "My cars").click();
    await button(page, "Open, YP17 KRI").click();
    await expect(page.getByRole("region", { name: /^Conversation/ })).toHaveCount(2);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await button(page, `Account, ${PERSON}`).click();
    await button(page, "Sign out").click();
    for (const tab of [page, old]) {
      await expect(
        tab.locator("[data-account]").getByRole("link", { name: "Sign in" }),
      ).toBeVisible();
      await expect(tab.locator("dialog[open]")).toHaveCount(0);
      await expect(tab.locator("body")).not.toContainText(LEFT);
    }
    await page.goBack();
    // The home page first takes the chat's own step back (useChatStep.ts), which would undo the next address.
    await page.waitForURL(`${site.origin}/`);
    await expect(
      page.locator("[data-account]").getByRole("link", { name: "Sign in" }),
    ).toBeVisible();
    await expect(page.locator("body")).not.toContainText(LEFT);

    await signIn(page, NEXT);
    await expectNextPersonsPage(page);
    await button(page, "My cars").click();
    await expect(cards(page)).toHaveCount(1);
    await expect(page.locator("body")).not.toContainText(/YP17|LD21|alex@/);
    expect(callsOf(NEXT)).toEqual(["list"]);
  });
});
