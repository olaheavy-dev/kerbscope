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
});

test("a long question keeps its ending and waits for a correction", async ({ page }) => {
  const sent: string[] = [];
  await page.route("**/api/v1/assistant/stream", (route) => {
    sent.push(route.request().postDataJSON().message);
    return route.fulfill({ status: 503 });
  });
  await page.goto("/");
  const box = page.getByLabel(BOX);
  const submit = page.locator("form button[type=submit]");
  await expect(submit).toBeEnabled();
  const start = "Is this a fair price? ";
  const end = " The garage wants £130.";
  const question = (length: number) => start.padEnd(length - end.length, "a") + end;

  // Type across the limit, then replace only the middle, keeping the price at the end.
  await box.fill(question(999));
  await box.press("End");
  await box.press("?");
  await expect(submit).toBeEnabled();
  await box.press("?");
  await expect(box).toHaveValue(question(999) + "??");
  await expect(submit).toBeDisabled();
  await box.fill(question(999));
  for (const length of [999, 1000, 1001]) {
    await box.evaluate(
      (input: HTMLInputElement, [first, last]) => {
        input.setSelectionRange(first!, input.value.length - last!);
      },
      [start.length, end.length],
    );
    await page.keyboard.insertText(question(length).slice(start.length, -end.length));
    await expect(box).toHaveValue(question(length));
    await expect(submit).toBeEnabled({ enabled: length <= 1000 });
  }
  await expect(box).toHaveAccessibleDescription("Use 1,000 characters or fewer.");
  await box.press("Enter");
  await expect(box).toHaveValue(question(1001));
  expect(sent).toEqual([]);

  await box.fill(question(1000));
  await expect(box).not.toHaveAttribute("aria-invalid");
  await box.press("Enter");
  await expect.poll(() => sent).toEqual([question(1000)]);
});
