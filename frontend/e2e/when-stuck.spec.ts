import { expect, stuckReport, test } from "./when-stuck";

// The report asks Chromium, and one set of colours is enough to prove it.
test.beforeEach(({ browserName }, testInfo) => {
  test.skip(browserName !== "chromium" || testInfo.project.name !== "light");
});

test("a page that runs well says that it runs and draws", async ({ browser, context, page }) => {
  await page.goto("/about");
  const report = await stuckReport(browser, [context]);
  expect(report).toContain("[stuck] Page 1, /about:");
  expect(report).toContain("It runs script (visible");
  expect(report).toContain("it draws frames");
  expect(report).toMatch(/Process renderer \d+: worked \d+\.\d\d s of 1 s\./);
  expect(report).not.toContain("It runs no line of script");
});

test("a page in a script that does not end is reported as busy", async ({
  browser,
  context,
  page,
}) => {
  await page.goto("/about");
  await page.evaluate(() => {
    function spinsForThisTest() {
      const end = Date.now() + 8_000;
      while (Date.now() < end);
    }
    setTimeout(spinsForThisTest, 0);
  });
  await new Promise((done) => setTimeout(done, 200));
  const report = await stuckReport(browser, [context]);
  expect(report).toContain("It runs no line of script.");
  // The page's own process works the whole second. The 0.9 leaves room for how Chromium counts.
  const worked = [...report.matchAll(/Process renderer \d+: worked (\d+\.\d\d) s/g)].map(
    ([, time]) => Number(time),
  );
  expect(Math.max(...worked)).toBeGreaterThan(0.9);
  expect(report).not.toContain("draws");
});
