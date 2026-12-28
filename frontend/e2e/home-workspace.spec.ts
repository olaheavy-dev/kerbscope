import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";

// The home page asks which made-up cars it may offer. No backend runs here, so answer for it.
test.beforeEach(({ page }) =>
  page.route("**/api/v1/vehicles/sample-cars", (route) => route.fulfill({ json: { plates: [] } })),
);

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const MOCK_AUDIT_PAYLOAD = {
  vehicle: {
    registrationNumber: "YP17KRI",
    make: "FORD",
    model: "FIESTA",
    yearOfManufacture: 2017,
    colour: "SILVER",
    fuelType: "PETROL",
    engineCapacityCc: 998,
    co2Emissions: 99,
    euroStatus: "EURO 6",
    taxStatus: "Taxed",
    motStatus: "Valid",
    bodyArchetype: "unknown",
    taxDueDate: "2027-03-01",
    motExpiryDate: "2027-03-14",
    dateOfLastV5CIssued: "2022-05-10",
    markedForExport: false,
    monthOfFirstRegistration: "2017-03",
  },
  motHistory: [
    {
      testNumber: "1001",
      completedDate: "2024-03-14",
      result: "PASSED",
      odometerMiles: 42100,
      defects: [],
      expiryDate: "2025-03-13",
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: "2024-03-14T10:00:00Z",
    },
    {
      testNumber: "1002",
      completedDate: "2025-03-14",
      result: "PASSED",
      odometerMiles: 51250,
      defects: [
        {
          text: "Nearside front brake disc worn, pitted or scored",
          severity: "ADVISORY",
          zone: "front_left_brake",
        },
      ],
      expiryDate: "2026-03-13",
      odometerUnit: "mi",
      odometerAvailable: true,
      completedAtUtc: "2025-03-14T11:30:00Z",
    },
  ],
  motHistoryRead: true,
  verification: {
    ulezStatus: "Compliant",
    ulezCompliant: true,
    ulezReason: "EURO 6 petrol/hybrid meets UK ULEZ standard (Euro 4+).",
    clockingDetected: false,
    clockingFlags: [],
    averageAnnualMiles: 9150,
  },
  provenance: {
    vehicleSource: "live-production",
    motSource: "live",
  },
};

const ANSWER = {
  runId: "12345678-aaaa-bbbb-cccc-1234567890ab",
  handoff: {
    fromAgent: "Kerbscope Orchestrator",
    toAgent: "Kerbscope MOT & History Analyst",
    toAgentId: "mot-history-analyst",
    intent: "vehicle-mot-and-history",
    reasonCode: "registration-audit-requested",
  },
  status: "Completed",
  summary: "The latest MOT was a pass with one advisory.",
  effectiveTools: [],
  toolReceipts: [],
  citations: [],
  requiresHumanApproval: false,
  approvalNote: null,
  events: [],
  draftLetter: null,
};

for (const [width, height] of [
  [360, 740],
  [390, 844],
  [768, 1024],
  [820, 1180],
  [844, 390],
  [1024, 768],
  [1440, 900],
  [1920, 1080],
] as const) {
  test(`the home page fits at ${width} x ${height}, with nothing too small to press`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBe(true);
    const smallTargets = await page.evaluate(() =>
      Array.from(document.querySelectorAll("button, a, input"))
        .map((el) => {
          const { width, height } = el.getBoundingClientRect();
          return [el.textContent || el.id, Math.min(width, height)] as const;
        })
        .filter(([, size]) => size > 0 && size < 44),
    );
    expect(smallTargets).toEqual([]);
    if (height >= 700) {
      await expect(page.getByRole("button", { name: "Go", exact: true })).toBeInViewport({
        ratio: 1,
      });
    }
  });
}

test("a demo with made-up cars offers one to try, and still fits a phone", async ({ page }) => {
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: ["YP17 KRI"] } }),
  );
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Try YP17 KRI" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Go", exact: true })).toBeInViewport({
    ratio: 1,
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
});

test("the reason a check failed is on the screen", async ({ page }) => {
  await page.route("**/api/v1/vehicles/audit", (route) => route.fulfill({ status: 503 }));
  for (const [width, height] of [
    [1024, 768],
    [360, 740],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.getByLabel(/number plate$/).fill("AB12 CDI");
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await expect(page.getByRole("alert").filter({ hasText: "We could not check" })).toBeInViewport({
      ratio: 1,
    });
  }
});

test("the colours follow the device until the person chooses", async ({ page }) => {
  const background = (rgb: string) =>
    expect(page.locator("html")).toHaveCSS("background-color", rgb);
  const LIGHT = "rgb(246, 247, 249)";
  const DARK = "rgb(17, 18, 21)";
  // The colours must be right before React starts, so its files never arrive on this first visit.
  await page.route("**/_next/static/chunks/**/*.js", (route) => route.abort());
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/pricing", { waitUntil: "commit" });
  await background(LIGHT);
  await page.unroute("**/_next/static/chunks/**/*.js");

  await page.goto("/pricing");
  await expect(page.getByRole("button", { name: "Switch to dark theme" })).toBeVisible();
  await page.emulateMedia({ colorScheme: "dark" });
  await background(DARK);
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  await background(LIGHT);

  // The choice stays on the next page and visit, whatever the device does.
  await page.goto("/");
  await background(LIGHT);
  await expect(page.getByRole("button", { name: "Switch to dark theme" })).toBeVisible();
  // Wait until the page has heard about each change, or the last check would prove nothing.
  await page.evaluate(() => {
    const device = window.matchMedia("(prefers-color-scheme: light)");
    device.addEventListener("change", () => {
      document.body.dataset.heard = device.matches ? "light" : "dark";
    });
  });
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(page.locator("body")).toHaveAttribute("data-heard", colorScheme);
    await background(LIGHT);
  }
});

test("every page has the logo, the main links and the footer, and fits a small phone", async ({
  page,
}) => {
  await page.route("**/api/v1/vehicles/audit", (route) =>
    route.fulfill({ json: MOCK_AUDIT_PAYLOAD }),
  );
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ["/", "/pricing", "/cases/YP17KRI", "/nothing-here"]) {
    await page.goto(path);
    // The car page changes its whole content once its record arrives.
    await page.waitForLoadState("networkidle");
    const header = page.getByRole("banner");
    await expect(header.getByText("Kerbscope", { exact: true }).locator("svg")).toBeVisible();
    await expect(header.getByRole("link", { name: "Garage quote" })).toBeVisible();
    expect((await header.boundingBox())!.height, `one row on ${path}`).toBeLessThan(72);
    const footer = page.getByRole("contentinfo");
    await expect(footer).toContainText("not part of DVLA, DVSA or GOV.UK");
    for (const name of [
      "Check a car",
      "Garage quote",
      "Your rights",
      "Open Government Licence v3.0",
    ]) {
      await expect(footer.getByRole("link", { name })).toBeVisible();
    }
    // The car page hides what does not fit, so also check where the last button ends. The second
    // time, the text is twice as large.
    for (const size of ["100%", "200%"]) {
      await page.evaluate((fontSize) => {
        document.documentElement.style.fontSize = fontSize;
      }, size);
      const theme = (await header.getByRole("button", { name: /^Switch to/ }).boundingBox())!;
      expect(theme.x + theme.width, `${path} at ${size}`).toBeLessThanOrEqual(360);
    }
    await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(0);
  }
});

for (const width of [768, 1024, 1280]) {
  test(`the footer links stay on the screen with very large text at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/pricing");
    for (const size of ["100%", "200%"]) {
      await page.evaluate((fontSize) => {
        document.documentElement.style.fontSize = fontSize;
      }, size);
      const ends = await page
        .getByRole("contentinfo")
        .getByRole("link")
        .evaluateAll((links) => links.map((link) => link.getBoundingClientRect().right));
      expect(ends).toHaveLength(4);
      expect(Math.max(...ends), size).toBeLessThanOrEqual(width);
    }
  });
}

const askBox = (page: Page) => page.getByRole("textbox", { name: /number plate$/ });

/** Opens the chat with a car already checked. */
async function checkedCar(page: Page, audit = MOCK_AUDIT_PAYLOAD) {
  await page.route("**/api/v1/vehicles/audit", (route) => route.fulfill({ json: audit }));
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByLabel(/number plate$/).fill("YP17 KRI");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByRole("article", { name: "Result for YP17KRI" })).toBeVisible();
}

/** The large window that is open over the chat. */
const inWindow = (page: Page) => page.getByRole("dialog");

async function closeWindow(page: Page) {
  await inWindow(page).getByRole("button", { name: "Close" }).click();
  await expect(inWindow(page)).toBeHidden();
}

/** Answers the four rights questions, and waits for the result. */
async function answerRights(page: Page) {
  await page.route("**/api/v1/verifiers/cra-window", (route) =>
    route.fulfill({
      json: {
        tier: "ShortTermRightToReject",
        daysSincePurchase: 0,
        daysRemainingInCurrentWindow: 30,
        creditCardLiability: "NotCreditCard",
        statutoryCitation: "",
        summary: "",
        lastDayToReject: "2099-04-09",
        lastDayOfSixMonths: "2099-09-09",
      },
    }),
  );
  const today = await page.evaluate(() =>
    new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" }),
  );
  await page.getByRole("button", { name: "Answer four questions" }).click();
  await inWindow(page).getByLabel("A dealer", { exact: true }).check();
  await inWindow(page).getByLabel("When did you get the car?").fill(today);
  await inWindow(page).getByLabel("When did you first notice the fault?").fill(today);
  await inWindow(page).getByLabel("Hire purchase (HP)").check();
  await inWindow(page).getByRole("button", { name: "Check my rights" }).click();
  await expect(inWindow(page).getByText("You are here")).toBeVisible();
}

/** Fills in the newest quote, checks it and writes the message. */
async function answerQuote(page: Page) {
  await page.route("**/api/v1/verifiers/quote-check", (route) =>
    route.fulfill({
      json: {
        subtotalExVatGbp: 12345.67,
        vatAmountGbp: 2469.13,
        totalGbp: 14814.8,
        vatDifferenceGbp: 0,
        totalDifferenceGbp: 100,
        result: "WrongTotal",
      },
    }),
  );
  await page.getByRole("button", { name: "Type in the quote" }).last().click();
  const quote = inWindow(page);
  await quote.getByLabel("What is it for? (optional)").first().fill("Front brake discs");
  await quote.getByLabel("Price, in pounds").first().fill("12345.67");
  await quote.getByLabel("Total on the quote, in pounds (optional)").fill("14914.80");
  await quote.getByRole("button", { name: "Check the sums and the MOT" }).click();
  const heading = quote.getByRole("heading", { name: /^The total is £100.00 more/ });
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport({ ratio: 1 });
  await quote.getByRole("button", { name: "Write the message" }).click();
  await expect(quote.getByLabel("Your message")).toBeFocused();
}

const noViolations = async (page: Page) => {
  const axe = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(axe.violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
};

for (const colorScheme of ["light", "dark"] as const) {
  test(`the chat passes axe and looks right in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    // Tall enough that the bar at the bottom covers nothing: axe measures only what is not covered.
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 3000 });
    await page.route("**/api/v1/assistant/stream", (route) => route.fulfill({ json: ANSWER }));
    await checkedCar(page);
    await noViolations(page);
    await page.getByRole("button", { name: "View details" }).click();
    await expect(page.getByRole("heading", { name: "When you go to see it" })).toBeVisible();
    await noViolations(page);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await page.getByRole("button", { name: /^What does this mean/ }).click();
    await askBox(page).fill("What did the last MOT find?");
    await page.getByRole("button", { name: "Ask" }).click();
    await expect(page.getByTestId("chat-turn").last()).toContainText(ANSWER.summary);
    await page.getByRole("button", { name: "Write a letter" }).click();
    await page.getByRole("button", { name: "The garage", exact: true }).click();
    await answerQuote(page);
    await inWindow(page).getByText("VAT on a garage quote").click();
    await noViolations(page);
    await closeWindow(page);
    await page.getByRole("button", { name: "Change car" }).click();
    await noViolations(page);
  });
}

// A landmark is a part that a screen reader can jump to. The bar with the plate is one (#336).
test("everything on the chat is inside a landmark, with a car and without one", async ({
  page,
}) => {
  const outside = async () =>
    (await new AxeBuilder({ page }).withRules(["region"]).analyze()).violations;

  await page.goto("/");
  await page.getByRole("button", { name: "Write a letter" }).click();
  await expect(page.getByRole("button", { name: "Choose a car" })).toBeVisible();
  expect(await outside()).toEqual([]);

  await checkedCar(page);
  await expect(page.getByRole("region", { name: "Car in this chat" })).toContainText("YP17KRI");
  expect(await outside()).toEqual([]);

  await page.getByRole("button", { name: "Change car" }).click();
  await expect(page.getByText("Type the number plate in the box below.")).toBeVisible();
  expect(await outside()).toEqual([]);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`rights and the letter in the chat pass axe in ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await checkedCar(page);
    await page.getByRole("button", { name: "Write a letter" }).click();
    await page.getByRole("button", { name: "The dealer or finance company" }).click();
    await answerRights(page);
    const answer = page.locator("h2:focus");
    await expect(answer).toHaveText(/return/i);
    await expect(answer).toBeInViewport({ ratio: 1 });
    await inWindow(page).getByLabel("Return the car and get back what you have paid").check();
    await inWindow(page).getByLabel("What is wrong with the car?").fill("The brakes grind.");
    await inWindow(page).getByLabel("The finance company's name").fill("Sample Finance");
    await inWindow(page).getByLabel("The dealer's name").fill("Sample Motors");
    await inWindow(page).getByLabel("Your agreement number").fill("A1");
    await inWindow(page).getByLabel("Your name").fill("Sam Sample");
    await inWindow(page).getByRole("button", { name: "Write the letter" }).click();
    await expect(inWindow(page).getByLabel("Your letter")).toBeFocused();
    await page.setViewportSize({ width: 390, height: 8000 });
    await noViolations(page);
    await closeWindow(page);
    await noViolations(page);
  });
}

for (const [width, height] of [
  [360, 740],
  [390, 844],
  [768, 1024],
  [844, 390],
  [1440, 900],
] as const) {
  test(`every card and its window fit at ${width} x ${height}, with nothing too small to press`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    const fits = async (what: string) => {
      // Going to a part of the window must not push its bar away.
      const close = inWindow(page).getByRole("button", { name: "Close" });
      if ((await inWindow(page).count()) > 0) await expect(close).toBeInViewport({ ratio: 1 });
      for (const size of ["100%", "200%"]) {
        await page.evaluate((fontSize) => {
          document.documentElement.style.fontSize = fontSize;
        }, size);
        expect(
          await page.evaluate(() => {
            const open = document.querySelector("dialog[open]");
            const box = open?.querySelector("[data-scroller]") ?? document.documentElement;
            const right = box.getBoundingClientRect().left + box.clientWidth;
            if (box.scrollWidth <= box.clientWidth) return [];
            const walker = document.createTreeWalker(open ?? document.body, NodeFilter.SHOW_TEXT);
            const wide = [`${box.scrollWidth} in ${box.clientWidth}`];
            const range = document.createRange();
            while (walker.nextNode()) {
              range.selectNodeContents(walker.currentNode);
              const end = range.getBoundingClientRect().right;
              if (end > right) wide.push(`${walker.currentNode.textContent} ${end}`);
            }
            return wide;
          }),
          `${what} is too wide at ${size}`,
        ).toEqual([]);
      }
      await page.evaluate(() => document.documentElement.style.removeProperty("font-size"));
      const small = await page.evaluate(() =>
        Array.from(
          document.querySelectorAll("main button, main a:not(p a), form button, form input"),
        )
          // A link inside a sentence follows its line. The whole label of a choice can be pressed.
          .map((el) => (el.matches("[type=radio], [type=checkbox]") ? el.closest("label")! : el))
          .map((el) => [el.textContent, el.getBoundingClientRect().height] as const)
          .filter(([, size]) => size > 0 && size < 44),
      );
      expect(small, what).toEqual([]);
    };
    await checkedCar(page);
    await page.getByRole("button", { name: "Garage quote", exact: true }).click();
    await fits("the cards before an answer");
    await answerQuote(page);
    await fits("the quote's window");
    await closeWindow(page);
    await page.getByRole("button", { name: "My rights" }).click();
    await answerRights(page);
    await fits("the rights window");
    await closeWindow(page);
    await fits("the cards with an answer");
    await page.getByRole("button", { name: "Write the letter" }).click();
    await expect(inWindow(page).getByRole("heading", { name: /^Write to the/ })).toBeInViewport();
    await fits("the letter's window");
  });
}

test("the first question gets one answer, and a failed one can be tried again", async ({
  page,
}) => {
  let runs = 0;
  await page.route("**/api/v1/assistant/stream", (route) => {
    runs += 1;
    return runs === 1
      ? route.fulfill({ status: 503, json: {} })
      : route.fulfill({ json: { ...ANSWER, handoff: { ...ANSWER.handoff, toAgentId: "" } } });
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await askBox(page).fill("Can I take a faulty car back?");
  await page.keyboard.press("Enter");

  const turn = page.getByTestId("chat-turn");
  await expect(turn.getByRole("alert")).toBeVisible();
  expect(runs).toBe(1);
  await noViolations(page);
  await turn.getByRole("button", { name: "Try again" }).click();
  await expect(turn).toContainText(ANSWER.summary);
  await expect(turn).toHaveCount(1);
  expect(runs).toBe(2);
  // What people type stays out of the address.
  expect(new URL(page.url()).search).toBe("");
});

test("leaving for the car page and coming back never asks twice or locks the page", async ({
  page,
}) => {
  let runs = 0;
  let answer = () => {};
  await page.route("**/api/v1/assistant/stream", async (route) => {
    runs += 1;
    if (runs === 1) await new Promise<void>((resolve) => (answer = resolve));
    await route.fulfill({ json: ANSWER }).catch(() => {});
  });
  await checkedCar(page);
  await askBox(page).fill("Is this a good buy?");
  await page.keyboard.press("Enter");
  await expect.poll(() => runs).toBe(1);

  const visit = async () => {
    await page.getByRole("button", { name: /^View details/ }).click();
    await page.getByRole("link", { name: "Open this car as a page" }).click();
    await expect(page).toHaveURL(/\/cases\/YP17KRI$/);
    await page.goBack();
    await expect(page.getByRole("article", { name: "Result for YP17KRI" })).toBeVisible();
  };

  // Leaving while the answer loads keeps the question and offers it again.
  await visit();
  answer();
  const turn = page.getByTestId("chat-turn").last();
  await expect(turn).toContainText("stopped when you left this page");
  await turn.getByRole("button", { name: "Try again" }).click();
  await expect(turn).toContainText(ANSWER.summary);
  expect(runs).toBe(2);

  // Leaving once it is answered asks nothing more, so the next question is the third run.
  await visit();
  await expect(page.getByTestId("chat-turn")).toHaveCount(2);
  await askBox(page).fill("Has it failed before?");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("chat-turn")).toHaveCount(3);
  await expect(page.getByTestId("chat-turn").last()).toContainText(ANSWER.summary);
  expect(runs).toBe(3);
});

for (const [width, height] of [
  [390, 844],
  [1440, 900],
] as const) {
  test(`choices and answers come into view at ${width} x ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    let answer: () => void = () => {};
    const answered = new Promise<void>((resolve) => (answer = resolve));
    const summary = Array.from({ length: 30 }, (_, i) => `Fact ${i + 1} about this car.`).join(
      "\n",
    );
    let runs = 0;
    await page.route("**/api/v1/assistant/stream", async (route) => {
      runs += 1;
      if (runs === 1) return route.fulfill({ json: { ...ANSWER, status: "TopicNeeded" } });
      await answered;
      return route.fulfill({ json: { ...ANSWER, summary } });
    });
    await checkedCar(page);
    await askBox(page).fill("Has it failed before?");
    await page.getByRole("button", { name: "Ask" }).click();

    const choices = page.getByRole("group", { name: "What do you need help with?" });
    await expect(choices).toBeFocused();
    const last = choices.getByRole("button", { name: "Write a letter" });
    await expect(last).toBeInViewport({ ratio: 1 });
    // The bar at the bottom must not lie over the last choice.
    const bar = (await page
      .getByRole("button", { name: "Garage quote", exact: true })
      .boundingBox())!;
    const choice = (await last.boundingBox())!;
    expect(choice.y + choice.height).toBeLessThan(bar.y);

    // The wait shows first, then the start of the answer, even when the answer is long.
    await choices.getByRole("button", { name: "Car history and MOT" }).click();
    const turn = page.getByTestId("chat-turn").last();
    const question = turn.getByText("Has it failed before?");
    await expect(page.getByTestId("chat-waiting")).toBeInViewport({ ratio: 1 });
    answer();
    await expect(turn).toContainText("Fact 30 about this car.");
    await expect(question).toBeInViewport({ ratio: 1 });
    await expect(turn.getByRole("heading")).toBeInViewport({ ratio: 1 });
    await expect.poll(async () => (await question.boundingBox())!.y).toBeLessThan(150);
  });
}

test("a check typed in the question box shows its progress and its problem", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await checkedCar(page);
  let answer: () => void = () => {};
  const answered = new Promise<void>((resolve) => (answer = resolve));
  await page.unroute("**/api/v1/vehicles/audit");
  await page.route("**/api/v1/vehicles/audit", async (route) => {
    await answered;
    return route.fulfill({ status: 503 });
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  await askBox(page).fill("LD21 VWI");
  await page.keyboard.press("Enter");
  // The plate shows in its box, and once only.
  await expect(page.getByLabel(/number plate$/)).toHaveValue(/^LD21 ?VWI$/);
  const progress = page.getByText("Checking this car's records");
  await expect(progress).toBeInViewport({ ratio: 1 });
  await page.evaluate(() => window.scrollTo(0, 0));
  answer();
  await expect(page.getByRole("main").getByRole("alert")).toBeInViewport({ ratio: 1 });
});

test("a slow press on a choice at the bottom of a short screen still chooses it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await checkedCar(page);
  await page.getByRole("button", { name: "My rights" }).click();
  await page.getByRole("button", { name: "Answer four questions" }).click();
  const choice = inWindow(page).getByLabel("Hire purchase (HP)");
  // As low as it can be, where a scroll to the choice would move it away from the pointer.
  await choice.evaluate((input) => {
    const scroller = input.closest("[data-scroller]")!;
    const below = input.getBoundingClientRect().bottom - scroller.getBoundingClientRect().bottom;
    scroller.scrollBy({ top: below + 4, behavior: "instant" });
  });
  const box = (await choice.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  expect(
    await choice.evaluate((input, at) => document.elementFromPoint(at.x, at.y) === input, { x, y }),
    "nothing covers the choice",
  ).toBe(true);

  await page.mouse.move(x, y);
  await page.mouse.down();
  // A person holds the button for longer than a frame. The page must not move under the pointer.
  await page.waitForTimeout(150);
  expect((await choice.boundingBox())!.y).toBeCloseTo(box.y, 0);
  await page.mouse.up();
  await expect(choice).toBeChecked();
});

for (const [width, height] of [
  [360, 740],
  [844, 600],
] as const) {
  test(`going back up to a date shows all of it at ${width} x ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await checkedCar(page);
    await page.getByRole("button", { name: "My rights" }).click();
    await page.getByRole("button", { name: "Answer four questions" }).click();
    for (const [name, next] of [
      [
        "When did you first notice the fault?",
        inWindow(page).getByLabel("Debit card, bank transfer, cash or a bank loan"),
      ],
      [
        "When did you get the car?",
        inWindow(page).getByLabel("When did you first notice the fault?"),
      ],
    ] as const) {
      const date = inWindow(page).getByLabel(name);
      await next.focus();
      // The date starts half above the part that scrolls, under the bar with the Close button.
      await date.evaluate((input) => {
        const scroller = input.closest("[data-scroller]")!;
        const top = input.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
        scroller.scrollBy({ top: top + 20, behavior: "instant" });
      });
      // A date has a stop for its day, month and year, so the first press can stay inside the next one.
      await expect(async () => {
        await page.keyboard.press("Shift+Tab");
        await expect(date).toBeFocused({ timeout: 100 });
      }).toPass();
      await expect
        .poll(() =>
          date.evaluate((input) => {
            const { left, top, width } = input.getBoundingClientRect();
            return document.elementFromPoint(left + width / 2, top + 3) === input;
          }),
        )
        .toBe(true);
    }
  });
}

test("going back up a quote with the keyboard keeps each field in view", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await checkedCar(page);
  await page.getByRole("button", { name: "Garage quote", exact: true }).click();
  await answerQuote(page);
  const covered: string[] = [];
  let reached = false;
  for (let step = 0; step < 30 && !reached; step += 1) {
    await page.keyboard.press("Shift+Tab");
    const { name, top, bottom, isPlate, isBig } = await page.evaluate(async () => {
      // Safari scrolls to a field after the key press, on a later frame.
      for (let frame = 0; frame < 3; frame += 1) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
      }
      const field = document.activeElement!;
      const box = field.getBoundingClientRect();
      const at = (y: number) => {
        const hit = document.elementFromPoint(box.left + box.width / 2, y);
        return hit !== null && (field.contains(hit) || hit.contains(field));
      };
      return {
        name: `${field.tagName} ${field.id} ${field.textContent.slice(0, 40)}`,
        top: at(box.top + 2),
        bottom: at(box.bottom - 2),
        isPlate: field.id.endsWith("-plate"),
        isBig: box.height > 300,
      };
    });
    if (!top || (!bottom && !isBig)) covered.push(name);
    reached = isPlate;
  }
  expect(reached).toBe(true);
  expect(covered).toEqual([]);
});

for (const size of ["100%", "200%"]) {
  test(`a new logbook and the car's window fit a narrow phone at ${size}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const issued = new Date().toISOString().slice(0, 10);
    await page.route("**/api/v1/vehicles/audit", (route) =>
      route.fulfill({
        json: {
          ...MOCK_AUDIT_PAYLOAD,
          vehicle: { ...MOCK_AUDIT_PAYLOAD.vehicle, dateOfLastV5CIssued: issued },
        },
      }),
    );
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.getByLabel(/number plate$/).fill("YP17 KRI");
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await expect(page.getByRole("region", { name: "New logbook" })).toBeVisible();
    await page.evaluate((fontSize) => {
      document.documentElement.style.fontSize = fontSize;
    }, size);
    const tooWide = (selector: string) =>
      page.locator(selector).evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(await tooWide("html")).toBe(0);
    await page.getByRole("button", { name: "View details" }).click();
    await expect(page.getByRole("heading", { name: "When you go to see it" })).toBeVisible();
    expect(await tooWide("dialog [role=region][tabindex]")).toBe(0);
  });
}

for (const width of [320, 390, 768, 1024, 1440, 1920]) {
  test(`the Ask bar lines up with what is above it at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const sides = async (box: Locator) => {
      const { x, width: wide } = (await box.boundingBox())!;
      return [Math.round(x), Math.round(x + wide)];
    };
    const askBar = askBox(page).locator("xpath=ancestor::form");
    const heading = page.getByRole("heading", { level: 1 });
    expect((await sides(askBar))[0]).toBe((await sides(heading))[0]);
    expect((await sides(askBar))[0]).toBe((await sides(page.locator("header span").first()))[0]);
    await expect(page.getByRole("textbox")).toHaveCount(1);

    const isOneRow = async (names: string[]) => {
      const tops = names.map(
        async (name) => (await page.getByRole("button", { name, exact: true }).boundingBox())!.y,
      );
      expect(new Set((await Promise.all(tops)).map(Math.round)).size, names.join()).toBe(1);
    };
    await isOneRow(["Garage quote", "My rights", "Write a letter"]);

    await checkedCar(page);
    const card = page.getByRole("article", { name: "Result for YP17KRI" });
    expect(await sides(askBar)).toEqual(await sides(card));
    await isOneRow(["Change car", "Start again"]);
    const plate = (await page.getByText("YP17KRI", { exact: true }).first().boundingBox())!;
    const change = (await page.getByRole("button", { name: "Change car" }).boundingBox())!;
    expect(plate.y).toBeGreaterThan(change.y);
    expect(plate.y).toBeLessThan(change.y + change.height);
  });
}

test("a number plate typed before the page has started is not lost", async ({ page }) => {
  let start = () => {};
  const started = new Promise<void>((resolve) => (start = resolve));
  await page.route("**/_next/static/chunks/**/*.js", async (route) => {
    await started;
    await route.continue();
  });
  await page.goto("/", { waitUntil: "commit" });
  await askBox(page).fill("LD21 VWI");
  await expect(page.getByRole("button", { name: "Go", exact: true })).toBeVisible();
  start();
  await expect(page.getByRole("button", { name: "Check", exact: true })).toBeVisible();
  await expect(askBox(page)).toHaveValue("LD21 VWI");
});

test("the box turns from a plate into a text box and back, and nothing moves", async ({ page }) => {
  // The colours change over a moment, and a contrast check in the middle of that measures neither look.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const box = askBox(page);
  const size = async () =>
    box.evaluate((field) => field.closest("form")!.getBoundingClientRect().toJSON());
  const look = box.locator("xpath=ancestor::*[@data-look]");
  const before = await size();
  for (const [text, words, kind] of [
    ["YP17 KRI", "Check", "plate"],
    ["Is this quote right?", "Ask", "text"],
    ["", "Go", "plate"],
  ] as const) {
    await box.fill(text);
    await expect(look).toHaveAttribute("data-look", kind);
    await expect(page.getByRole("button", { name: words, exact: true })).toBeVisible();
    expect(await size()).toEqual(before);
    const { violations } = await new AxeBuilder({ page }).include("form").analyze();
    expect(violations).toEqual([]);
  }
});

test("a fault answer opens the selected 3D pin without moving the chat", async ({
  page,
  browserName,
  isMobile,
}) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: "reduce" });
  const files: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith(".glb")) files.push(request.url());
  });
  const latest = MOCK_AUDIT_PAYLOAD.motHistory[1]!;
  await checkedCar(page, {
    ...MOCK_AUDIT_PAYLOAD,
    motHistory: [
      {
        ...latest,
        defects: [
          ...latest.defects,
          { text: "Offside rear tyre worn", severity: "ADVISORY", zone: "rear_right_tyre" },
          { text: "Front brake disc worn", severity: "ADVISORY", zone: "front_brakes" },
        ],
      },
    ],
  });
  await page.getByRole("button", { name: /What does this mean.*rear tyre/i }).click();
  const open = page.getByRole("button", { name: "See it on the car" });
  await open.focus();
  await expect(open).toBeInViewport();
  const scroll = await page.evaluate(() => scrollY);
  expect(files).toEqual([]);
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  const tyre = dialog.getByRole("button", { name: /^MOT item 2,/ });
  await expect(tyre).toHaveAttribute("aria-pressed", "true", { timeout: 20000 });
  await expect(tyre).toHaveAttribute("data-hidden", "false", { timeout: 20000 });
  await expect(dialog).toContainText("The MOT text does not give the side for");
  await expect(page.locator("canvas")).toHaveCount(1);
  expect(await page.locator("canvas").evaluate((c) => getComputedStyle(c).touchAction)).toBe(
    "none",
  );
  const disc = dialog.getByRole("button", { name: /^MOT item 1,/ });
  await disc.click();
  await expect(disc).toHaveAttribute("aria-pressed", "true");
  await expect(disc).toHaveAttribute("data-hidden", "false");
  await expect(disc).toBeInViewport();
  await expect(tyre).toHaveAttribute("aria-pressed", "false");
  await expect(dialog.getByRole("status").filter({ hasText: /MOT item 1\./ })).toBeVisible();

  if (browserName === "chromium") await noViolations(page);

  // Send a finger drag to the browser so its normal scrolling behaviour is exercised too.
  if (browserName === "chromium" && isMobile) {
    const region = dialog.getByRole("region", { name: "Details", exact: true });
    const top = await region.evaluate((e) => e.scrollTop);
    const before = await disc.evaluate((e) => e.getAttribute("style"));
    const box = (await dialog.locator("canvas").boundingBox())!;
    const x = box.x + 32;
    const y = box.y + box.height - 30;
    const client = await page.context().newCDPSession(page);
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (const shift of [25, 50, 75, 100]) {
      await client.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x + shift, y: y - shift }],
      });
    }
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await client.detach();
    await expect.poll(() => disc.evaluate((e) => e.getAttribute("style"))).not.toBe(before);
    await expect(dialog).toBeVisible();
    expect(await region.evaluate((e) => e.scrollTop)).toBe(top);
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(askBox(page)).toBeVisible();
  expect(await page.evaluate(() => scrollY)).toBe(scroll);
  expect(files).toHaveLength(1);
});

test("a fault without graphics keeps its picture and returns to its own answer on close", async ({
  page,
}) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await checkedCar(page);
  await page.getByRole("button", { name: /^What does this mean/ }).click();
  const open = page.getByRole("button", { name: "See it on the car" });
  const dialog = page.getByRole("dialog");
  for (const how of ["button", "back", "outside"]) {
    if (how === "outside" && page.viewportSize()!.width < 1200) continue;
    await open.click();
    await expect(dialog.getByText(/The 3D view could not open/)).toBeVisible();
    await expect(
      dialog.getByText("Illustration: representative image, not this specific car."),
    ).toBeVisible();
    await expect(dialog.getByRole("button", { name: /^Inspect MOT defect 1,/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    if (how === "button") await dialog.getByRole("button", { name: "Close", exact: true }).click();
    else if (how === "back") await page.goBack();
    else await page.mouse.click(4, 100);
    await expect(dialog).toBeHidden();
    await expect(open).toBeFocused();
    await expect(askBox(page)).toBeVisible();
  }
});

const compareParts = "See what this looks like";
const exampleLabel = "An example. This is not a photo of this car.";

for (const [text, zone, severity, title, zoom] of [
  ["Front brake disc worn", "front_brakes", "ADVISORY", "Brake disc wear", "Zoom in"],
  [
    "Nearside Front Tyre tread depth below requirements of 1.6mm",
    "front_left_tyre",
    "DANGEROUS",
    "Tyre tread wear",
    "Wear bars",
  ],
  [
    "Offside Front Coil spring fractured or broken",
    "front_right_suspension",
    "MAJOR",
    "Coil springs",
    "See the break",
  ],
  [
    "Nearside front suspension arm bush split",
    "front_left_suspension",
    "MAJOR",
    "Suspension bushes",
    "See the split",
  ],
] as const) {
  test(`compare parts from an answer: ${title}`, async ({ page, browserName }) => {
    test.slow();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await checkedCar(page, {
      ...MOCK_AUDIT_PAYLOAD,
      motHistory: [{ ...MOCK_AUDIT_PAYLOAD.motHistory[1]!, defects: [{ text, zone, severity }] }],
    });
    await page.getByRole("button", { name: /^What does this mean/ }).click();
    const open = page.getByRole("button", { name: compareParts });
    await expect(page.locator("canvas")).toHaveCount(0);
    await open.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: title });
    await expect(dialog.getByText(exampleLabel)).toBeInViewport();
    const turn = dialog.getByRole("button", { name: "Turn left" });
    await expect(turn).toBeEnabled({ timeout: 20000 });
    const canvas = dialog.locator("canvas");
    const before = await canvas.screenshot();
    await turn.press("Enter");
    await expect.poll(async () => before.equals(await canvas.screenshot())).toBe(false);
    await dialog.getByRole("button", { name: zoom }).click();
    await expect(dialog.getByRole("button", { name: "Zoom out" })).toBeVisible();
    await dialog.getByRole("heading", { name: "Ask the seller" }).scrollIntoViewIfNeeded();
    await expect(dialog.getByText(exampleLabel)).toBeInViewport();
    expect(
      await dialog.locator("[data-scroller]").evaluate((e) => e.scrollWidth - e.clientWidth),
    ).toBe(0);
    if (browserName === "chromium" && title === "Brake disc wear") await noViolations(page);
    await page.keyboard.press("Escape");
    await expect(open).toBeFocused();
    await expect(page.locator("canvas")).toHaveCount(0);
  });
}

test("compare parts without graphics and return with Back", async ({ page }) => {
  await checkedCar(page);
  const restore = await page.evaluateHandle(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = () => null;
    return () => {
      HTMLCanvasElement.prototype.getContext = original;
    };
  });
  await page.getByRole("button", { name: /^What does this mean/ }).click();
  const open = page.getByRole("button", { name: compareParts });
  await open.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/The 3D view is unavailable/)).toBeVisible();
  await expect
    .poll(() => dialog.locator("img").evaluate((e: HTMLImageElement) => e.naturalWidth))
    .toBeGreaterThan(0);
  const retry = dialog.getByRole("button", { name: "Try 3D again" });
  await expect(dialog.getByText(/grooves into the disc/)).toBeVisible();
  await expect(dialog.getByText(/Has a garage checked the front discs/)).toBeVisible();
  await expect(dialog.getByText(exampleLabel)).toBeInViewport();
  await restore.evaluate((reset) => reset());
  await retry.click();
  await expect(dialog.getByRole("button", { name: "Turn left" })).toBeEnabled({ timeout: 20000 });
  await expect(retry).toHaveCount(0);
  await page.goBack();
  await expect(open).toBeFocused();
});
