import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { car } from "../src/lib/reportCard/testing/cars";

const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const PLATE = "YP17 KRI";

/**
 * Not an answer that our server gives: a car with only a plate in its vehicle details breaks the page that draws it. From that moment
 * every request fails. Gives back what the page asked for after the check.
 */
async function breakThePage(page: Page, alsoBreak?: () => void): Promise<string[]> {
  const asked: string[] = [];
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  if (alsoBreak) await page.evaluate(alsoBreak);
  await page.route("**/*", (route) => {
    asked.push(`${route.request().url()} ${route.request().postData() ?? ""}`);
    return route.abort();
  });
  await page.route("**/api/v1/vehicles/audit", (route) =>
    route.fulfill({ json: { ...car(), vehicle: { registrationNumber: PLATE } } }),
  );
  await page.getByLabel(/number plate$/).fill(PLATE);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("We could not show this page");
  return asked;
}

/** The error page has our header. When that breaks too, only the last error page is left. */
async function breakEveryPage(page: Page): Promise<string[]> {
  const asked = await breakThePage(page, () => {
    // The button for light and dark reads the theme from here. Writing it still works.
    const real = document.documentElement.dataset;
    const broken = new Proxy(real, {
      get() {
        throw new Error("The header broke.");
      },
      set: (_, name, value: string) => {
        real[String(name)] = value;
        return true;
      },
    });
    Object.defineProperty(document.documentElement, "dataset", {
      configurable: true,
      get: () => broken,
    });
  });
  await expect(page.getByRole("navigation")).toHaveCount(0);
  await expect(page.getByRole("banner")).toHaveText("Kerbscope");
  return asked;
}

const STATES = [
  {
    name: "a wrong address",
    open: async (page: Page) => {
      await page.goto("/nothing-here");
    },
    title: "We could not find that page",
    line: "Check the address, or go to the home page.",
    actions: ["Check a car on the home page"],
  },
  {
    name: "a page that breaks",
    open: breakThePage,
    title: "We could not show this page",
    line: "Try again. If it still does not work, go to the home page.",
    actions: ["Try again", "Go to the home page"],
  },
  {
    name: "a site that breaks",
    open: breakEveryPage,
    title: "We could not show this page",
    line: "Try again. If it still does not work, go to the home page.",
    actions: ["Try again", "Go to the home page"],
  },
];

for (const { name, open, title, line, actions } of STATES) {
  test(`${name}: says what happened, and fits a small phone with large text`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await open(page);
    const main = page.getByRole("main");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(main.getByText(line)).toBeVisible();
    await expect(main.locator("a, button")).toHaveText(actions);
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(violations.map(({ id }) => id)).toEqual([]);
    for (const size of ["100%", "200%"]) {
      await page.evaluate((fontSize) => {
        document.documentElement.style.fontSize = fontSize;
      }, size);
      // A page can cut off what is too wide, so its own width says nothing.
      const tooWide = await page.locator("main *").evaluateAll((all) =>
        all
          .filter((element) => !element.closest("svg") || element.tagName === "svg")
          .filter((element) => element.getBoundingClientRect().right > window.innerWidth)
          .map((element) => element.textContent),
      );
      expect(tooWide, `at ${size}`).toEqual([]);
      for (const action of await main.locator("a, button").all()) {
        const box = await action.boundingBox();
        expect(Math.min(box!.width, box!.height), `at ${size}`).toBeGreaterThanOrEqual(44);
      }
    }
  });

  test(`${name}: the keyboard, forced colours and no motion`, async ({ page }) => {
    await page.emulateMedia({ forcedColors: "active" });
    await open(page);
    const main = page.getByRole("main");
    await expect(main.locator("svg")).toBeVisible();
    expect(await main.evaluate((part) => part.getAnimations({ subtree: true }).length)).toBe(0);
    await main.locator("a, button").first().focus();
    for (const action of actions) {
      const button = main.getByText(action, { exact: true });
      await expect(button).toBeFocused();
      // Without the page's colours, only a line shows where the button and the focus are.
      await expect(button).toHaveCSS("border-top-style", "solid");
      await expect(button).toHaveCSS("outline-style", "solid");
      await page.keyboard.press("Tab");
    }
  });
}

test("a wrong address works with no scripts", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const page = await context.newPage();
  await page.goto("/nothing-here");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("We could not find that page");
  await expect(page.getByRole("main").locator("svg")).toBeVisible();
  await page.getByRole("link", { name: "Check a car on the home page" }).click();
  await expect(page).toHaveURL("/");
  await context.close();
});

for (const { name, open } of [
  { name: "a page that breaks", open: breakThePage },
  { name: "a site that breaks", open: breakEveryPage },
]) {
  test(`${name}: needs no request, and tells nobody the number plate or the error`, async ({
    page,
  }) => {
    const asked = await open(page);
    await expect(page.getByRole("main").locator("svg")).toBeVisible();
    await expect(page.locator("img")).toHaveCount(0);
    const font = await page.evaluate(() => {
      const name = getComputedStyle(document.body).fontFamily.split(",")[0];
      return [...document.fonts].find(({ family }) => family === name)?.status;
    });
    expect(font).toBe("loaded");
    await expect(page.locator("body")).not.toContainText(/YP17|KRI|TypeError|broke|undefined/);
    expect(await page.title()).not.toMatch(/YP17/i);
    expect(page.url()).not.toMatch(/YP17/i);
    expect(asked.filter((each) => /YP17|KRI|TypeError/i.test(each))).toEqual([]);
  });

  test(`${name}: both buttons lead back to a page that works`, async ({ page }) => {
    await open(page);
    await page.unroute("**/*");
    await page.getByRole("link", { name: "Go to the home page" }).click();
    await expect(page.getByLabel(/number plate$/)).toBeVisible();
    await open(page);
    await page.unroute("**/*");
    // Takes away what broke the header, if anything did.
    await page.evaluate(() => Reflect.deleteProperty(document.documentElement, "dataset"));
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("What do you need help with?");
  });
}

for (const { name, open } of [
  { name: "a page that breaks", open: breakThePage },
  { name: "a site that breaks", open: breakEveryPage },
]) {
  test(`${name}: with no network, both buttons stay on our page and say so`, async ({
    page,
    context,
  }) => {
    await open(page);
    await page.unroute("**/*");
    await context.setOffline(true);
    const status = page.getByRole("main").getByRole("status");
    await expect(status).toHaveText("");
    for (const action of ["Try again", "Go to the home page"]) {
      const button = page.getByRole("main").getByText(action, { exact: true });
      await button.focus();
      await page.keyboard.press("Enter");
      await expect(status).toHaveText(
        "We still cannot reach Kerbscope. Check your internet connection, or try again in a few minutes.",
      );
      await expect(button).toBeFocused();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "We could not show this page",
      );
    }
    const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
    expect(violations.map(({ id }) => id)).toEqual([]);

    await context.setOffline(false);
    await page.evaluate(() => Reflect.deleteProperty(document.documentElement, "dataset"));
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("What do you need help with?");
  });

  test(`${name}: the browser tab says so, until the page works again`, async ({ page }) => {
    await open(page);
    await expect(page).toHaveTitle("We could not show this page | Kerbscope");
    await page.unroute("**/*");
    await page.evaluate(() => Reflect.deleteProperty(document.documentElement, "dataset"));
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("What do you need help with?");
    await expect(page).toHaveTitle("Kerbscope: check a used car before you buy it");
  });
}

test("a page that breaks: the name in the header also leads to the home page", async ({ page }) => {
  await breakThePage(page);
  await page.unroute("**/*");
  await page.getByRole("banner").getByRole("link", { name: "Kerbscope", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("What do you need help with?");
});

test("while a car loads, nothing moves when less motion is on", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
  // Never answers, so the chat stays in this state.
  await page.route("**/api/v1/vehicles/audit", () => {});
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByLabel(/number plate$/).fill("YP17 KRI");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  const waiting = page.getByTestId("car-waiting");
  await expect(waiting).toContainText("Checking this car's records");
  const moving = await waiting
    .locator("[class*='animate-']")
    .evaluateAll((all) =>
      all.map((shape) => getComputedStyle(shape).animationName).filter((name) => name !== "none"),
    );
  expect(moving).toEqual([]);
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations.map(({ id }) => id)).toEqual([]);
});

test("a car that loads looks as approved", async ({ page }) => {
  // The shapes stand still, so the picture is always the same.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
  await page.route("**/api/v1/vehicles/audit", () => {});
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByLabel(/number plate$/).fill("YP17 KRI");
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByTestId("car-waiting")).toBeVisible();
  await expect(page).toHaveScreenshot("loading.png", { maxDiffPixelRatio: 0.01 });
});

test("a page that breaks says so, and looks as approved", async ({ page }) => {
  await breakThePage(page);
  await expect(page).toHaveScreenshot("could-not-show.png", { maxDiffPixelRatio: 0.01 });
});

test("a site that breaks says so, and looks as approved", async ({ page }) => {
  await breakEveryPage(page);
  await expect(page).toHaveScreenshot("could-not-show-last.png", { maxDiffPixelRatio: 0.01 });
});
