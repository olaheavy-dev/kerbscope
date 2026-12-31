import { expect, type Page, test } from "@playwright/test";

// A question that our notes answer (#539). The real API searches, chooses the part in code and sends the words. The
// journeys run with the AI off, and only the AI sends a question with no car to a specialist. So `topic` is added to the
// question here, in place of the AI's choice. The answer is the API's own. No question names a car, so none needs a sample.
async function ask(page: Page, question: string, topic: "History" | "Rights") {
  await page.route(
    "**/api/v1/assistant/stream",
    (route) => route.continue({ postData: { ...route.request().postDataJSON(), topic } }),
    { times: 1 },
  );
  await page.getByRole("textbox").first().fill(question);
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const answer = page.getByTestId("chat-turn").last().getByRole("article", { name: "Answer" });
  await expect(answer.getByText("How Kerbscope worked this out")).toBeVisible();
  return answer;
}

test("a person reads the short words of the right part, and opens the full rule", async ({
  page,
}) => {
  await page.goto("/");
  for (const [question, words, rule] of [
    ["How much tread is legal?", "at least 1.6 mm of tread", "in the primary grooves"],
    ["theres a bulge in my tyre", "A lump, bulge or tear is Dangerous", "Normal undulations"],
    [
      "Someone removed the DPF",
      "almost always illegal to use on the road",
      "cut open and rewelded",
    ],
  ] as const) {
    const answer = await ask(page, question, "History");
    await expect(answer).toContainText(words);
    await expect(answer.getByText(rule)).toBeHidden();
    await answer.getByText("Read the full rule").click();
    await expect(answer.getByText(rule)).toBeVisible();
    await expect(answer.getByRole("link", { name: /\(MOT / })).toHaveAttribute(
      "href",
      /^https:\/\/www\.gov\.uk\/guidance\/mot-inspection-manual/,
    );
    await expect(answer).toContainText("Northern Ireland has different MOT rules.");
    await expect(answer).toContainText("Open Government Licence v3.0");
    await expect(answer).not.toContainText("OGL-3.0");
    await expect(answer).not.toContainText("not legal advice");
  }

  const zone = await ask(page, "Does my petrol car meet the ULEZ standard?", "History");
  await expect(zone).toContainText("The standard is Euro 4 for a petrol car");
  await expect(zone.getByRole("link", { name: "checker for London ULEZ" })).toHaveAttribute(
    "href",
    "https://tfl.gov.uk/modes/driving/check-your-vehicle/",
  );

  const subframe = await ask(page, "rusty sub-frame", "History");
  await expect(subframe).toContainText("The car fails its MOT if a subframe is badly rusted.");

  // We do not know the word "blister", so it could be any part. The most dangerous one comes first.
  const all = await ask(page, "There is a blister on my tyre", "History");
  await expect(all.getByRole("heading", { level: 3 }).first()).toHaveText(
    "Lumps, bulges and tears",
  );
  await expect(all).toContainText("at least 1.6 mm of tread");
  await expect(all).toContainText("A cut fails the MOT");

  // The right to cancel an online purchase came first here, and it says nothing about a fault (#626).
  const fault = await ask(page, "They sold me a car with a hidden fault", "Rights");
  await expect(fault.getByRole("link", { name: /\(CRA 2015 s\./ }).first()).toBeVisible();
  await expect(fault).not.toContainText("completely online or by phone");
  await expect(fault).toContainText("General information, not legal advice.");

  // Law for a buyer comes after four questions. An answer about a private sale needs none of them.
  const law = await ask(page, "I bought it from a private seller. My rights?", "Rights");
  await expect(law).toContainText("Consumer Rights Act 2015");
  await expect(law).toContainText("General information, not legal advice.");
});
