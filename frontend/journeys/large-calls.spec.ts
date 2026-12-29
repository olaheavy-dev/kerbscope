import { expect, type Page, test } from "@playwright/test";
import { connect } from "node:net";

// No page sends a call this large, so the test makes the page's own call larger on its way out (#388). The real
// servers refuse it. The API takes 16 KB from a question. The web server refuses more than 64 KB itself.
const enlarge = (page: Page, path: string, bytes: number) =>
  page.route(`**/api/v1/${path}`, (route) =>
    route.continue({ postData: route.request().postData() + " ".repeat(bytes) }),
  );

const ask = async (page: Page, text: string) => {
  await page.getByRole("textbox", { name: /number plate$/ }).fill(text);
  await page.getByRole("button", { name: "Ask", exact: true }).click();
};

for (const [server, bytes] of [
  ["the API", 20_000],
  ["the web server", 5_000_000],
] as const) {
  test(`a question that ${server} finds too large says so, and the next one works`, async ({
    page,
  }) => {
    await page.goto("/");
    await enlarge(page, "assistant/stream", bytes);
    const refused = page.waitForResponse("**/api/v1/assistant/stream", {
      timeout: 3_000, // Without this, a wait for the browser to send the rest would pass.
    });
    await ask(page, "Can I get my money back?");
    expect((await refused).status()).toBe(413);
    const answer = page.getByRole("article", { name: "Answer" });
    await expect(answer.getByRole("alert")).toContainText(
      "Kerbscope could not answer just now. Your car checks are not affected.",
    );

    await page.unroute("**/api/v1/assistant/stream");
    await ask(page, "Can I get my money back?");
    await expect(
      page.getByTestId("chat-turn").last().getByRole("button", { name: "Car history and MOT" }),
    ).toBeVisible();
  });
}

test("a quote that is too large says so, and keeps what was typed", async ({ page }) => {
  await page.goto("/#quote");
  await page.getByRole("button", { name: "Type in the quote" }).click();
  const quote = page.getByRole("dialog");
  await quote.getByLabel("What is it for? (optional)").fill("Front brake discs");
  await quote.getByLabel("Price, in pounds").fill("100");
  await enlarge(page, "verifiers/quote-check", 5_000_000);
  await quote.getByRole("button", { name: "Check the quote" }).click();

  await expect(
    quote.getByText(
      "We could not check the quote just now. Your figures are still here. Try again.",
    ),
  ).toBeVisible();
  await expect(quote.getByLabel("What is it for? (optional)")).toHaveValue("Front brake discs");
});

test("a call that never ends and gives no length is refused", async ({ baseURL }) => {
  const { hostname, port } = new URL(baseURL!);
  const answer = await new Promise<string>((resolve, reject) => {
    const caller = connect(Number(port), hostname, () => {
      caller.write(
        "POST /api/v1/assistant/run HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\n" +
          "Transfer-Encoding: chunked\r\n\r\n",
      );
      caller.write(`${(70_000).toString(16)}\r\n${" ".repeat(70_000)}\r\n`);
    });
    caller.once("data", (data) => {
      resolve(data.toString());
      caller.destroy();
    });
    caller.once("error", reject);
    caller.once("close", () => reject(new Error("The server closed it with no answer.")));
  });
  expect(answer).toMatch(/^HTTP\/1\.1 413 /);
});
