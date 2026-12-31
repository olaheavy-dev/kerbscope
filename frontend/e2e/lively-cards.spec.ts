import { readFileSync } from "node:fs";
import { join } from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";

import { atEachSize, expectNoSidewaysScroll, expectWholeDrawing } from "./drawings";
import { wholeWindow } from "./whole-window";

// The cards that start a check, and an answer in words (#514). The limits are in limits.spec.ts. No backend runs here,
// so the answer is prepared.
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const LONG =
  "You can ask the dealer for a free repair within six months of the day that you got the car. " +
  "The dealer pays for the repair, also for the parts and the work.\n" +
  "Write down what is wrong, e.g. The noise and the day that you first heard it, and keep the messages.";

/** A passage of our own sources, as the API sends it (GuidePassage.cs), with the short words of some of its parts. */
function passage(file: string, ref: string, ...names: string[]) {
  const text = readFileSync(join(__dirname, "../../backend/data/rag-seed", file), "utf8");
  const [, canonicalUrl = "", licence = ""] =
    /^canonical_url: (.+)\nlicence: (.+)$/m.exec(text) ?? [];
  const where = /^where: (.+)$/m.exec(text)?.[1] ?? null;
  const section = text.split(/^## /m).find((words) => words.startsWith(`[${ref}]`))!;
  const [heading = ""] = section.split("\n");
  const [content = "", ...short] = section.slice(heading.length).split(/^### In short: /m);
  const parts = short.map((part) => {
    const [title = "", ...lines] = part.split("\n");
    const LABEL = /^(Use for|Until [\d-]+|Link|Free advice): (.+)$/;
    const valuesOf = (label: string) =>
      lines.flatMap((line) => (line.startsWith(label) ? (LABEL.exec(line)?.[2] ?? []) : []));
    // The amounts that end on a day are left out, so the picture does not change on that day.
    const words = lines
      .filter((line) => !LABEL.test(line))
      .join("\n")
      .trim()
      .replace(/(?<=\S)\n(?=\S)/g, " ")
      .replace(/\n+/g, "\n");
    const links = valuesOf("Link").map((link) => {
      const [, name = "", url = ""] = /^\[(.+)\]\((.+)\)$/.exec(link)!;
      return { name, url };
    });
    return { title, words, links, freeAdvice: valuesOf("Free advice")[0] ?? null };
  });
  const isShort = names.length > 0;
  const words = isShort
    ? names.map((name) => {
        const part = parts.find((part) => part.title === name)!;
        return { ...part, title: names.length > 1 ? name : null };
      })
    : [
        {
          title: null,
          words: content.trim().replace(/\n+### More of the rule\n+/, "\n\n"),
          links: [],
          freeAdvice: null,
        },
      ];
  const title = heading.slice(ref.length + 3);
  return {
    summary: `${ref} (${title}), Open Government Licence v3.0: ${words.map((part) => part.words).join(" ")}`,
    guide: {
      factId: "source.1",
      words,
      fullText: isShort ? content.trim().replace(/\n+### More of the rule\n+/, "\n\n") : null,
      where,
      citation: { sectionRef: ref, title, canonicalUrl, licence },
    },
  };
}

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
});

async function look(page: Page, card: Locator, picture: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  expect(violations).toEqual([]);
  await wholeWindow(page);
  await expect(card).toHaveScreenshot(`${picture}.png`);
}

for (const { name, chip, button, parts } of [
  { name: "quote", chip: "Garage quote", button: "Type in the quote", parts: 13 },
  { name: "rights", chip: "Your rights", button: "Answer four questions", parts: 29 },
])
  test(`the ${name} card shows the tour's drawing until there is a result`, async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: chip, exact: true }).first().click();
    const start = page.getByRole("button", { name: button });
    await expect(start).toBeVisible();
    const card = page.getByRole("article").filter({ has: page.locator("[data-drawing]") });
    await look(page, card, name);

    await atEachSize(page, async (at) => {
      await expectWholeDrawing(card.locator("[data-drawing]"), parts, at);
      await expectNoSidewaysScroll(page, at);
      expect((await start.boundingBox())!.height, at).toBeGreaterThanOrEqual(44);
    });
    await page.emulateMedia({ forcedColors: "active" });
    await expect(start).toBeVisible();
  });

async function ask(
  page: Page,
  summary: string,
  status = "Completed",
  toAgentId = "consumer-rights-specialist",
  change: object = {},
) {
  await page.route("**/api/v1/assistant/stream", (route) =>
    route.fulfill({
      json: {
        runId: "run-1",
        handoff: {
          fromAgent: "Kerbscope Orchestrator",
          toAgent: "UK Consumer Rights",
          toAgentId,
          intent: "",
          reasonCode: "ai-chosen",
        },
        status,
        summary,
        effectiveTools: [],
        toolReceipts: [],
        citations: [],
        requiresHumanApproval: false,
        approvalNote: null,
        events: [],
        factIds: [],
        ...change,
      },
    }),
  );
  await page.goto("/");
  await page.getByLabel(/number plate$/).fill("What are my rights?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const answer = page.getByRole("article", { name: "Answer" });
  await expect(answer.getByText("How Kerbscope worked this out")).toBeVisible();
  return answer;
}

const sizes = (answer: Locator) =>
  answer
    .locator("> .bg-accent-soft > p")
    .evaluateAll((words) => words.map((word) => parseFloat(getComputedStyle(word).fontSize)));

test("a short answer in words is large on the blue panel", async ({ page }) => {
  const answer = await ask(page, "A dealer must sell a car that is of satisfactory quality.");
  expect(await sizes(answer)).toEqual([expect.any(Number)]);
  expect((await sizes(answer))[0]).toBeGreaterThan(16);
  await look(page, answer, "short-answer");
});

test("a long answer has only its first sentence large", async ({ page }) => {
  const answer = await ask(page, LONG);
  const [lead, rest] = await sizes(answer);
  expect(rest).toBe(16);
  expect(lead).toBeGreaterThan(16);
  await look(page, answer, "long-answer");

  await atEachSize(page, async (at) => {
    await expectNoSidewaysScroll(page, at);
    const frame = (await answer.boundingBox())!;
    const panel = (await answer.locator("> .bg-accent-soft").boundingBox())!;
    expect(panel.x + panel.width, at).toBeLessThanOrEqual(frame.x + frame.width);
  });
  // Without its colour, the panel still has an edge.
  await page.emulateMedia({ forcedColors: "active" });
  await expect(answer.locator("> .bg-accent-soft")).toHaveCSS("border-top-width", "1px");
});

async function askSource(page: Page, { summary, guide }: ReturnType<typeof passage>) {
  const isLaw = guide.citation.sectionRef.startsWith("C");
  const agent = isLaw ? "consumer-rights-specialist" : "mot-history-analyst";
  const answer = await ask(page, summary, "Completed", agent, {
    guides: [guide],
    factIds: [guide.factId],
    // Search always finds one more.
    citations: [guide.citation, { ...guide.citation, sectionRef: "MOT 0", title: "Not used" }],
  });
  // High enough that the bars of the page cover nothing of the picture.
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 1600 });
  return answer;
}

const MOT = "mot-manual/dvsa-mot-defects.md";
const TYRES = "mot-manual/dvsa-mot-tyres.md";
const ZONES = "uk-rules/clean-air-zones.md";
const WRITE_OFFS = "uk-rules/insurance-writeoffs.md";
const TAX = "uk-rules/vehicle-tax-ved.md";
const QUOTES = "playbooks/garage-quotes.md";
const DISPUTES = "playbooks/ombudsman-disputes.md";
const LUMPS = "Lumps, bulges and tears";
for (const { name, file, ref, parts, hasPicture } of [
  {
    name: "words-discs",
    file: MOT,
    ref: "MOT 1.1.14",
    parts: ["Brake discs and drums"],
    hasPicture: true,
  },
  { name: "words-tread", file: TYRES, ref: "MOT 5.2.3", parts: ["Tyre tread"], hasPicture: true },
  { name: "words-lumps", file: TYRES, ref: "MOT 5.2.3", parts: [LUMPS] },
  {
    name: "words-tyre",
    file: TYRES,
    ref: "MOT 5.2.3",
    parts: [LUMPS, "Tyre tread", "Cuts in a tyre"],
    hasPicture: true,
  },
  { name: "words-rust", file: MOT, ref: "MOT 6.1.1", parts: ["Rust on the car's structure"] },
  { name: "words-mounting", file: MOT, ref: "MOT Appendix A", parts: ["Rust near a mounting"] },
  {
    name: "words-filter",
    file: MOT,
    ref: "MOT 8.2.2",
    parts: ["The diesel filter"],
    hasPicture: true,
  },
  {
    name: "words-diesel",
    file: MOT,
    ref: "MOT 8.2.2",
    parts: ["Diesel smoke", "The diesel filter"],
  },
  {
    name: "words-zones",
    file: ZONES,
    ref: "UK-CAZ-EURO",
    parts: ["Which zones", "Does my car meet the standard", "Central London"],
    hasPicture: true,
  },
  {
    name: "words-standard",
    file: ZONES,
    ref: "UK-CAZ-EURO",
    parts: ["Does my car meet the standard"],
  },
  { name: "words-write-off", file: WRITE_OFFS, ref: "UK-WRITEOFF-CAT", parts: ["The categories"] },
  {
    name: "words-tax",
    file: TAX,
    ref: "UK-VED-V149",
    parts: ["The usual rate", "The extra for expensive cars"],
    hasPicture: true,
  },
  { name: "words-bill", file: QUOTES, ref: "PLAYBOOK-02", parts: ["What you have to pay"] },
  {
    name: "words-complaint",
    file: DISPUTES,
    ref: "PLAYBOOK-01",
    parts: ["A dealer or a garage", "Finance or a credit card"],
    hasPicture: true,
  },
])
  test(`short words come first, and the full rule is one tap away: ${name}`, async ({ page }) => {
    const source = passage(file, ref, ...parts);
    const answer = await askSource(page, source);
    const row = answer.getByText("Read the full rule");
    await expect(row).toBeVisible();
    await expect(answer.locator("details p").first()).toBeHidden();
    await expect(answer).not.toContainText("Not used");
    await expect(answer).not.toContainText("OGL-3.0");
    if (hasPicture) await look(page, answer, name);

    // From the keyboard too.
    await row.locator("..").press("Enter");
    await expect(answer.locator("details p").first()).toBeVisible();
    if (hasPicture) await look(page, answer, `${name}-open`);
    await atEachSize(page, async (at) => {
      expect((await row.locator("..").boundingBox())!.height, at).toBeGreaterThanOrEqual(44);
      // Each link is easy to press, also one inside a sentence.
      for (const link of await answer.getByRole("link").all())
        if (await link.isVisible())
          expect(Math.round((await link.boundingBox())!.height), at).toBeGreaterThanOrEqual(44);
      await expectNoSidewaysScroll(page, at);
    });
  });

test("a passage has its short words in the answer about a car", async ({ page }) => {
  const { summary, guide } = passage(TYRES, "MOT 5.2.3", LUMPS);
  const line = { tone: "neutral", title: null, items: [] };
  const answer = await ask(page, summary, "Completed", "mot-history-analyst", {
    guides: [guide],
    factIds: ["mot.latest", guide.factId],
    citations: [guide.citation],
    card: {
      intro: null,
      car: {
        registrationNumber: "YP17 KRI",
        yearOfManufacture: 2017,
        make: "FORD",
        model: "FIESTA",
      },
      lines: [
        { ...line, id: "mot.latest", tone: "clear", title: "Passed its last MOT", text: null },
        { ...line, id: guide.factId, text: summary },
      ],
      sources: null,
    },
  });
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 1600 });
  await expect(answer.getByText("Read the full rule")).toBeVisible();
  await look(page, answer, "words-with-car");
  await atEachSize(page, (at) => expectNoSidewaysScroll(page, at));
});

// Nobody has approved short words for a subframe yet.
test("a question about a part with no short words gets the full rule", async ({ page }) => {
  const answer = await askSource(page, passage(MOT, "MOT 6.1.1"));
  await expect(answer).toContainText("subframe");
  await expect(answer.getByText("Read the full rule")).toHaveCount(0);
  await look(page, answer, "source-subframe");
  await atEachSize(page, (at) => expectNoSidewaysScroll(page, at));
});

// Nobody has approved short words for these yet.
for (const { name, file, ref, isTooLong } of [
  { name: "source-law", file: "statutes/consumer-rights-act-2015.md", ref: "CRA 2015 s.22" },
  {
    name: "source-six-months",
    file: "statutes/consumer-rights-act-2015.md",
    ref: "CRA 2015 s.19",
  },
  // Its first sentence is too long to be large.
  {
    name: "source-longest",
    file: "statutes/consumer-credit-act-1974.md",
    ref: "CCA 1974 s.100",
    isTooLong: true,
  },
])
  test(`a law shows all its words, its link, and that it is not advice: ${ref}`, async ({
    page,
  }) => {
    const answer = await askSource(page, passage(file, ref));
    const text = await answer
      .locator("> .bg-accent-soft p")
      .evaluateAll((words) => words.map((word) => parseFloat(getComputedStyle(word).fontSize)));
    if (isTooLong) expect(text).toEqual([16]);
    else {
      expect(text).toEqual([expect.any(Number), 16]);
      expect(text[0]).toBeGreaterThan(16);
    }
    await expect(answer.getByText("General information, not legal advice.")).toBeVisible();
    await expect(answer.getByText("Read the full rule")).toHaveCount(0);
    await look(page, answer, name);
    await atEachSize(page, (at) => expectNoSidewaysScroll(page, at));
  });

test("a refusal is not on the blue panel", async ({ page }) => {
  const answer = await ask(page, "We could not check that answer.", "EvidenceUnavailable");
  await expect(answer.locator("> .bg-accent-soft")).toHaveCount(0);
});
