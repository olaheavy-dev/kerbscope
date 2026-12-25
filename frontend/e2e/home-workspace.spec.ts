import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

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
      await expect(page.getByRole("button", { name: "Check this car" })).toBeInViewport({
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
  await expect(page.getByRole("button", { name: "Check this car" })).toBeInViewport({ ratio: 1 });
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
    await page.getByLabel("Number plate").fill("AB12");
    await page.getByRole("button", { name: "Check this car" }).click();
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
  await page.goto("/quote", { waitUntil: "commit" });
  await background(LIGHT);
  await page.unroute("**/_next/static/chunks/**/*.js");

  await page.goto("/quote");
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
  for (const path of ["/", "/quote", "/rights", "/cases/YP17KRI", "/nothing-here"]) {
    await page.goto(path);
    const header = page.getByRole("banner");
    await expect(header.getByText("Kerbscope", { exact: true }).locator("svg")).toBeVisible();
    await expect(
      header.getByRole("link", {
        name: ["/quote", "/rights"].includes(path) ? "Check a car" : "Garage quote",
      }),
    ).toBeVisible();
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

test("Active 40/60 Split stage renders cleanly with WCAG 2.2 AA in Dark and Light modes", async ({
  page,
}) => {
  await page.route("**/api/v1/vehicles/audit", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(MOCK_AUDIT_PAYLOAD),
    });
  });

  await page.route("**/api/v1/verifiers/quote-math", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        subtotalExVatGbp: 365,
        vatAmountGbp: 73,
        totalIncVatGbp: 438,
        unmatchedExVatGbp: 145,
        potentialSavingsIncVatGbp: 174,
      }),
    });
  });

  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });

  await page.getByLabel("Number plate").fill("YP17 KRI");
  await page.getByRole("button", { name: "Check this car" }).click();

  await expect(page.getByRole("region", { name: "3D vehicle showroom stage" })).toBeVisible();
  await expect(page.getByText("Vehicle check summary")).toBeVisible();

  const hasOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(hasOverflow).toBe(false);

  const darkAxe = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(
    darkAxe.violations.map(({ id, help, nodes }) => ({ id, help, nodes: nodes.length })),
  ).toEqual([]);

  // Toggle to Cool Chalk Light mode and verify WCAG 2.2 AA contrast.
  await page.getByRole("button", { name: "Switch to light theme" }).first().click();
  await expect(page.locator("html")).toHaveCSS("background-color", "rgb(246, 247, 249)");

  const lightAxe = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(
    lightAxe.violations.map(({ id, help, nodes }) => ({ id, help, nodes: nodes.length })),
  ).toEqual([]);
});

test("Active 40/60 Split shows side by side at 768px and 3D showroom first at 390px", async ({
  page,
}) => {
  await page.route("**/api/v1/vehicles/audit", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(MOCK_AUDIT_PAYLOAD),
    });
  });

  await page.route("**/api/v1/verifiers/quote-math", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        subtotalExVatGbp: 220,
        vatAmountGbp: 44,
        totalIncVatGbp: 264,
        unmatchedExVatGbp: 145,
        potentialSavingsIncVatGbp: 174,
      }),
    });
  });

  await page.setViewportSize({ width: 768, height: 600 });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Number plate").fill("YP17 KRI");
  await page.getByRole("button", { name: "Check this car" }).click();

  const chat = page.getByRole("region", { name: "Questions about this car" });
  const stage = page.getByRole("region", { name: "3D vehicle showroom stage" });
  await expect(stage).toBeVisible();

  const tabletChatBox = await chat.boundingBox();
  const tabletStageBox = await stage.boundingBox();
  expect(tabletChatBox).not.toBeNull();
  expect(tabletStageBox).not.toBeNull();
  expect(tabletStageBox!.x).toBeGreaterThan(tabletChatBox!.x);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  // Bottom tray content (OGL attribution link) remains reachable via stage scroll at 768x600.
  const oglLink = stage.getByRole("link", { name: "Open Government Licence v3.0" });
  await oglLink.scrollIntoViewIfNeeded();
  await expect(oglLink).toBeInViewport();

  // At 390px mobile width, 3D showroom stacks above the conversation column with zero overflow.
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileChatBox = await chat.boundingBox();
  const mobileStageBox = await stage.boundingBox();
  expect(mobileStageBox!.y).toBeLessThan(mobileChatBox!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});

test("the first question from the home page gets one answer", async ({ page }) => {
  let runs = 0;
  await page.route("**/api/v1/vehicles/audit", (route) =>
    route.fulfill({ json: MOCK_AUDIT_PAYLOAD }),
  );
  await page.route("**/api/v1/verifiers/quote-math", (route) => route.fulfill({ status: 503 }));
  await page.route("**/api/v1/assistant/stream", async (route) => {
    runs += 1;
    if (runs === 1) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({
      json: ANSWER,
    });
  });

  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Number plate").fill("YP17 KRI");
  await page.getByLabel("Your question (optional)").fill("Is this a good buy?");
  await page.getByRole("button", { name: "Check this car" }).click();

  const turn = page.getByTestId("page1-assistant-turn");
  await expect(turn.getByRole("alert")).toBeVisible();
  expect(runs).toBe(1);
  const axe = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(axe.violations.map(({ id }) => id)).toEqual([]);

  await turn.getByRole("button", { name: "Try again" }).click();
  await expect(turn).toContainText("The latest MOT was a pass with one advisory.");
  expect(runs).toBe(2);
});

test("leaving for the case file and coming back never asks twice or locks the page", async ({
  page,
}) => {
  let runs = 0;
  let answer = () => {};
  await page.route("**/api/v1/vehicles/audit", (route) =>
    route.fulfill({ json: MOCK_AUDIT_PAYLOAD }),
  );
  await page.route("**/api/v1/verifiers/quote-math", (route) => route.fulfill({ status: 503 }));
  await page.route("**/api/v1/assistant/stream", async (route) => {
    runs += 1;
    if (runs === 1) await new Promise<void>((resolve) => (answer = resolve));
    await route.fulfill({ json: ANSWER }).catch(() => {});
  });

  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Number plate").fill("YP17 KRI");
  await page.getByLabel("Your question (optional)").fill("Is this a good buy?");
  await page.getByRole("button", { name: "Check this car" }).click();
  await expect.poll(() => runs).toBe(1);

  const visit = async () => {
    await page.getByRole("link", { name: "Case file" }).click();
    await expect(page).toHaveURL(/\/cases\/YP17KRI/);
    await page.goBack();
    await expect(page.getByText("Vehicle check summary")).toBeVisible();
  };

  // Leaving while the answer loads keeps the question and offers it again.
  await visit();
  answer();
  const turn = page.getByTestId("page1-assistant-turn");
  await expect(turn).toContainText("stopped when you left this page");
  await turn.getByRole("button", { name: "Try again" }).click();
  await expect(turn).toContainText(ANSWER.summary);
  expect(runs).toBe(2);

  // Leaving once it is answered asks nothing more.
  await visit();
  await expect(turn).toHaveCount(1);
  // The next question is the third run, so coming back did not start one of its own.
  await page.getByLabel("Ask a follow-up question").fill("Has it failed before?");
  await page.keyboard.press("Enter");
  await expect(turn).toHaveCount(2);
  expect(runs).toBe(3);
});

test("a follow-up that needs a choice brings the four buttons into view", async ({ page }) => {
  await page.route("**/api/v1/vehicles/audit", (route) =>
    route.fulfill({ json: MOCK_AUDIT_PAYLOAD }),
  );
  await page.route("**/api/v1/verifiers/quote-math", (route) => route.fulfill({ status: 503 }));
  await page.route("**/api/v1/assistant/stream", (route) =>
    route.fulfill({ json: { ...ANSWER, status: "TopicNeeded" } }),
  );
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByLabel("Number plate").fill("YP17 KRI");
  await page.getByRole("button", { name: "Check this car" }).click();
  await expect(page.getByText("We could not add the VAT just now.")).toBeAttached();
  await page.getByLabel("Ask a follow-up question").fill("Is this fair?");
  await page.keyboard.press("Enter");

  await expect(page.getByRole("group", { name: "What do you need help with?" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Write a letter" })).toBeInViewport({ ratio: 1 });
});

for (const [width, height] of [
  [390, 844],
  [1440, 900],
] as const) {
  test(`a follow-up answer comes into view at ${width} x ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.route("**/api/v1/vehicles/audit", (route) =>
      route.fulfill({ json: MOCK_AUDIT_PAYLOAD }),
    );
    await page.route("**/api/v1/verifiers/quote-math", (route) => route.fulfill({ status: 503 }));
    let answer: () => void = () => {};
    const answered = new Promise<void>((resolve) => (answer = resolve));
    const summary = Array.from({ length: 30 }, (_, i) => `Fact ${i + 1} about this car.`).join(
      "\n",
    );
    await page.route("**/api/v1/assistant/stream", async (route) => {
      await answered;
      await route.fulfill({ json: { ...ANSWER, summary } });
    });
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.getByLabel("Number plate").fill("YP17 KRI");
    await page.getByRole("button", { name: "Check this car" }).click();
    await expect(page.getByText("We could not add the VAT just now.")).toBeAttached();
    await page.getByLabel("Ask a follow-up question").fill("Has it failed before?");
    await page.keyboard.press("Enter");

    // The wait shows first, then the start of the answer, even when the answer is long.
    await expect(page.getByText("Has it failed before?")).toBeInViewport({ ratio: 1 });
    answer();
    const turn = page.getByTestId("page1-assistant-turn");
    await expect(turn).toContainText("Fact 30 about this car.");
    await expect(page.getByText("Has it failed before?")).toBeInViewport({ ratio: 1 });
    await expect(turn.getByRole("heading")).toBeInViewport({ ratio: 1 });
    // The question is now at the top, so the start of the answer has the whole screen.
    await expect
      .poll(async () => (await page.getByText("Has it failed before?").boundingBox())?.y)
      .toBeLessThan(150);
  });
}
