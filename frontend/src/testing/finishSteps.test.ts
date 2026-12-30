import { finishSteps } from "./finishSteps";

/** Counts the steps back that the browser takes from now on. It waits for turns and not for a time: jsdom takes a
 * step in two turns, and a step can ask for one more. */
async function stepsFromNow() {
  let steps = 0;
  const count = () => steps++;
  window.addEventListener("popstate", count);
  for (let turn = 0; turn < 8; turn++) await new Promise((done) => setTimeout(done, 1));
  window.removeEventListener("popstate", count);
  return steps;
}

/** What a page does that is on its way back: it waits for the step, and can ask for one more. */
function goBack(more = 0) {
  window.addEventListener("popstate", () => more && goBack(more - 1), { once: true });
  window.history.back();
}

/** Keeps the computer busy, so that every timer that was set is due before the browser takes a step. */
function busy() {
  const end = performance.now() + 30;
  while (performance.now() < end);
}

beforeEach(() => {
  for (const address of ["/", "/chat", "/chat", "/chat"])
    window.history.pushState(null, "", address);
});

it("sees a step back that comes late, as the next test would", async () => {
  goBack();
  expect(await stepsFromNow()).toBe(1);
});

it.each([
  ["one step", 0],
  ["a step that asks for another", 1],
])("leaves nothing of %s for the next test", async (_, more) => {
  goBack(more);
  const finished = finishSteps();
  busy();
  await finished;
  expect(await stepsFromNow()).toBe(0);
  expect(window.location.pathname).toBe("/");
});
