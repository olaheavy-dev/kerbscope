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
  expect(report).toMatch(/Process renderer \d+: worked \d+\.\d\d s of \d+\.\d\d s\./);
  expect(report).not.toContain("It runs no line of script");
  expect(report).not.toContain("failed");
});

test("a frame that took long is in the report, with what started it", async ({
  browser,
  context,
  page,
}) => {
  await page.goto("/about");
  await page.evaluate(
    () =>
      new Promise((done) =>
        setTimeout(() => {
          const end = Date.now() + 400;
          while (Date.now() < end);
          done(null);
        }, 0),
      ),
  );
  const report = await stuckReport(browser, [context]);
  expect(report).toMatch(/A frame of \d{3,} ms, \d+ ms ago: TimerHandler:setTimeout/);
  expect(report).not.toContain("failed");
});

test("a page in a script that does not end is reported as busy", async ({
  browser,
  context,
  page,
}) => {
  await page.goto("/about");
  await page.evaluate(() => {
    function spinsForThisTest() {
      const end = Date.now() + 20_000;
      while (Date.now() < end);
    }
    setTimeout(spinsForThisTest, 0);
  });
  await new Promise((done) => setTimeout(done, 200));
  const report = await stuckReport(browser, [context]);
  expect(report).toContain("It runs no line of script.");
  // The page's own process works. How much depends on what else the computer does, so this asks for little.
  const worked = [...report.matchAll(/Process renderer \d+: worked (\d+\.\d\d) s/g)].map(
    ([, time]) => Number(time),
  );
  expect(Math.max(...worked)).toBeGreaterThan(0.1);
  expect(report).not.toContain("draws");
  // The script still runs. The page goes now, so that the end of the test does not wait for it.
  await page.close();
});
