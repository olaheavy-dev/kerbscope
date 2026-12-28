import { expect, type Page, test } from "@playwright/test";

const BOX = "Ask a question, or type a number plate";

// No backend runs here, so answer for it.
test.beforeEach(({ page }) =>
  page.route("**/api/v1/vehicles/sample-cars", (route) => route.fulfill({ json: { plates: [] } })),
);

/** Opens a page as a slow phone does: the words are there, but the page's code waits. */
async function openWithoutCode(page: Page, path: string) {
  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/_next/static/**/*.js*", async (route) => {
    await released;
    await route.continue();
  });
  await page.goto(path, { waitUntil: "commit" });
  return release;
}

test("words typed before the page is ready stay, and Enter does not load the page again", async ({
  page,
}) => {
  const release = await openWithoutCode(page, "/");
  let loads = 0;
  page.on("request", (request) => {
    if (request.isNavigationRequest()) loads += 1;
  });

  const box = page.getByLabel(BOX);
  await box.fill("Is this car any good?");
  await box.press("Enter");
  await expect(page.locator("form button[type=submit]")).toBeDisabled();

  release();
  await expect(page.locator("form button[type=submit]")).toBeEnabled();
  await expect(box).toHaveValue("Is this car any good?");
  expect(loads).toBe(0);

  await page.route("**/api/v1/assistant/stream", (route) => route.fulfill({ status: 503 }));
  await box.press("Enter");
  await expect(page.getByRole("main")).toContainText("Is this car any good?");
  await expect(page.getByRole("article", { name: "Answer" })).toBeVisible();
});

// A form in the server's own HTML can be sent before the page is ready, so its button must be disabled until then.
test("only the home page's box is a form before the page is ready", async ({ request }) => {
  const formsIn = async (path: string) => {
    const response = await request.get(path);
    expect(response.ok()).toBe(true);
    return ((await response.text()).match(/<form[\s>]/g) ?? []).length;
  };
  expect(await formsIn("/")).toBe(1);
  expect(await formsIn("/cases/YP17KRI")).toBe(0);
});
