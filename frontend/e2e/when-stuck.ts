import { test as base, type Browser, type BrowserContext, type Page } from "@playwright/test";

export * from "@playwright/test";

/**
 * What a page was doing when a test ran out of time (#621). Twice on GitHub a page with a car on it stopped
 * answering for 30 seconds, and no picture of it could be taken, so nothing said why. This asks Chromium itself,
 * which still answers when a page does not: which of its processes work, if the page can run a line of script
 * and draw a frame, and which scripts made its slow frames when it can say. It changes no time limit and retries nothing.
 */

const NO_ANSWER = "no answer";

/** The answer, or "no answer" after this long. A page that is stuck never answers, so nothing here may wait for it. */
async function within<T>(milliseconds: number, work: Promise<T>): Promise<T | typeof NO_ANSWER> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<typeof NO_ANSWER>((done) => {
    timer = setTimeout(() => done(NO_ANSWER), milliseconds);
  });
  try {
    return await Promise.race([work.catch(() => NO_ANSWER as typeof NO_ANSWER), late]);
  } finally {
    clearTimeout(timer);
  }
}

type Process = { type: string; id: number; cpuTime: number };

/** How long each of the browser's processes worked, between two readings about a second apart. */
async function processes(browser: Browser): Promise<string[]> {
  const session = await within(2_000, browser.newBrowserCDPSession());
  if (session === NO_ANSWER) return ["The browser's processes: could not be asked."];
  const read = async () => {
    const found = await within(2_000, session.send("SystemInfo.getProcessInfo"));
    return found === NO_ANSWER ? null : { at: Date.now(), list: found.processInfo as Process[] };
  };
  const before = await read();
  await new Promise((done) => setTimeout(done, 1_000));
  const after = await read();
  void within(1_000, session.detach());
  if (!before || !after) return ["The browser's processes: could not be asked."];
  const apart = ((after.at - before.at) / 1_000).toFixed(2);
  return after.list.map(({ type, id, cpuTime }) => {
    const earlier = before.list.find((each) => each.id === id)?.cpuTime ?? cpuTime;
    return `Process ${type} ${id}: worked ${(cpuTime - earlier).toFixed(2)} s of ${apart} s.`;
  });
}

/** Long work that the page itself recorded, with the script behind it, when the page can still say. */
// `String.raw` keeps the backslashes of the patterns inside.
const SLOW_FRAMES = String.raw`new Promise((done) => {
  const lines = [];
  try {
    new PerformanceObserver((list) => {
      for (const frame of list.getEntries().slice(-5))
        lines.push(
          "A frame of " + Math.round(frame.duration) + " ms, " + Math.round(performance.now() - frame.startTime) + " ms ago: " +
            (frame.scripts ?? [])
              .map((script) => String(script.invoker).replace(/https?:\/\/[^\/\s]+/g, "").replace(/[?#]\S*/g, "") + " " + script.sourceFunctionName + " " + new URL(script.sourceURL || location.href).pathname + " " + Math.round(script.duration) + " ms")
              .join("; "),
        );
    }).observe({ type: "long-animation-frame", buffered: true });
  } catch {
    lines.push("This browser records no slow frames.");
  }
  setTimeout(() => done(lines), 200);
})`;

const DRAWS = `Promise.race([
  new Promise((done) => requestAnimationFrame(() => done("draws frames"))),
  new Promise((done) => setTimeout(() => done("draws no frame in 1.5 s"), 1500)),
])`;

async function onePage(page: Page, number: number): Promise<string[]> {
  // Only the path: an address can hold more.
  const lines = [`Page ${number}, ${new URL(page.url()).pathname}:`];
  const session = await within(2_000, page.context().newCDPSession(page));
  if (session === NO_ANSWER) return [...lines, "  Chromium gave no connection to it."];
  const ask = async (expression: string) => {
    const found = await within(
      3_000,
      session.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }),
    );
    if (found === NO_ANSWER) return NO_ANSWER;
    // A fault in a question of ours must show, or a part of the report would be missing without a word.
    if (found.exceptionDetails)
      return [`A question of this report failed: ${found.exceptionDetails.text}`];
    return found.result.value as unknown;
  };
  const state = await ask("document.visibilityState + ', focus ' + document.hasFocus()");
  if (state === NO_ANSWER) {
    // Chromium stops or ends a running script only for a debugger that was on before, which would change every test.
    lines.push(
      "  It runs no line of script. A renderer process above that worked clearly more than 0 s is busy with script or",
      "  layout: on a loaded computer that can be well under the whole time. One at about 0 s waits for something",
      "  else, such as the GPU process.",
    );
  } else {
    const draws = await ask(DRAWS);
    lines.push(
      `  It runs script (${String(state)}), and ${draws === NO_ANSWER ? "then it stopped answering" : `it ${String(draws)}`}.`,
    );
    const slow = await ask(SLOW_FRAMES);
    if (Array.isArray(slow)) lines.push(...slow.map((line) => `  ${String(line)}`));
  }
  void within(1_000, session.detach());
  return lines;
}

/**
 * Every line starts with the same word, to find it in a long log. It holds no text of a page. Of an address it keeps
 * only the path, and a slow frame can name an element by its id.
 */
export async function stuckReport(browser: Browser, contexts: BrowserContext[]): Promise<string> {
  const lines = await processes(browser);
  const pages = contexts.flatMap((context) => context.pages());
  if (pages.length === 0) lines.push("No page was open.");
  for (const [index, page] of pages.entries()) lines.push(...(await onePage(page, index + 1)));
  return lines.map((line) => `[stuck] ${line}`).join("\n");
}

/** `test` for every file in this folder: the same as Playwright's, and it reports when a test runs out of time. */
export const test = base.extend<{ reportsWhenStuck: void }>({
  reportsWhenStuck: [
    async ({ browser, context, browserName }, use, testInfo) => {
      await use();
      if (testInfo.status !== "timedOut" || browserName !== "chromium") return;
      const report = await stuckReport(browser, [...new Set([context, ...browser.contexts()])]);
      console.log(`[stuck] ${testInfo.titlePath.join(" › ")}\n${report}`);
      await testInfo.attach("when-stuck.txt", { body: report, contentType: "text/plain" });
    },
    { auto: true },
  ],
});
