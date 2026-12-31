import { readFileSync } from "node:fs";
import { join } from "node:path";

import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import { atEachSize, expectNoSidewaysScroll } from "./drawings";
import { wholeWindow } from "./whole-window";

// The fact of an earlier question (#590). No backend runs here, so the answers are prepared, in the words of the server.
// journeys/earlier-question.spec.ts asks the real one.
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const TITLE = "About your earlier question";

/** A passage of our own guides. */
function guide(file: string, ref: string) {
  const text = readFileSync(join(__dirname, "../../backend/data/rag-seed", file), "utf8");
  const section = text.split(/^## /m).find((part) => part.startsWith(`[${ref}]`))!;
  const [heading = "", ...content] = section.split("\n");
  return { title: heading.slice(ref.length + 3), text: content.join("\n").trim() };
}

const code = {
  number: 1,
  factId: "obd.code",
  title: "Fault code P0420",
  text: "Catalyst System Efficiency Below Threshold (Bank 1).",
  source: "SAE J2012 / ISO 15031-6 generic OBD-II DTC",
  citation: null,
};
const tyreGuide = guide("mot-manual/dvsa-mot-tyres.md", "MOT 5.2.3");
const tyre = {
  number: 1,
  factId: "source.1",
  ...tyreGuide,
  source: null,
  citation: {
    sectionRef: "MOT 5.2.3",
    title: tyreGuide.title,
    canonicalUrl:
      "https://www.gov.uk/guidance/mot-inspection-manual-for-private-passenger-and-light-commercial-vehicles/5-axles-wheels-tyres-and-suspension",
    licence: "OGL-3.0",
  },
};
const BRAKES =
  "MOT 1.1.14 [OGL-3.0] (Brake discs and drums): A brake disc that is significantly and obviously worn is a Major defect.";

const EXAMPLES = {
  code: {
    first: "engine light is on, reader says P0420. what is it",
    then: "is that dangerous?",
    earlier: { ...code, comesFirst: true },
  },
  guide: {
    first: "theres a lump in the side of my tyre",
    then: "is that dangerous?",
    earlier: { ...tyre, comesFirst: true },
  },
  row: {
    first: "my reader says P0420 and I have had it checked by two garages who do not agree",
    then: "is this brake disc worn too much?",
    earlier: { ...code, comesFirst: false },
  },
};

const answer = (summary: string, earlier: object | null = null) => ({
  runId: "run-1",
  handoff: {
    fromAgent: "Kerbscope Orchestrator",
    toAgent: "Kerbscope MOT & History Analyst",
    toAgentId: "mot-history-analyst",
    intent: "",
    reasonCode: "ai-chosen",
  },
  status: "Completed",
  summary,
  effectiveTools: [],
  toolReceipts: [],
  citations: [],
  requiresHumanApproval: false,
  approvalNote: null,
  events: [],
  factIds: [],
  earlier,
});

async function ask(page: Page, { first, then, earlier }: (typeof EXAMPLES)[keyof typeof EXAMPLES]) {
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
  await page.route("**/api/v1/assistant/stream", (route) =>
    route.fulfill({
      json:
        route.request().postDataJSON().message === first
          ? answer(code.text)
          : answer(earlier.comesFirst ? `${TITLE}\n${earlier.text}` : BRAKES, earlier),
    }),
  );
  await page.goto("/");
  const answers = page.getByRole("article", { name: "Answer" });
  for (const [index, words] of [first, then].entries()) {
    await page.getByLabel(/number plate$/).fill(words);
    await page.getByRole("button", { name: "Ask", exact: true }).click();
    await expect(answers).toHaveCount(index + 1);
  }
  return answers.last();
}

for (const [name, example] of Object.entries(EXAMPLES))
  test(`the earlier fact, ${name}`, async ({ page, isMobile }) => {
    const card = await ask(page, example);
    const row = card.locator("details").filter({ hasText: TITLE });
    if (name === "row") {
      await expect(card.getByText(code.title)).toBeHidden();
      await expect(row).toContainText("“my reader says P0420 and I have had it checked by two…”");
    } else {
      await expect(card.getByRole("region", { name: TITLE })).toContainText(`“${example.first}”`);
      await expect(row).toHaveCount(0);
    }

    const looks = async (picture: string) => {
      const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
      expect(violations).toEqual([]);
      await wholeWindow(page);
      await expect(card).toHaveScreenshot(`${picture}.png`);
    };
    await looks(name);
    if (name === "row") {
      const summary = row.locator("summary");
      expect((await summary.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await summary.focus();
      await page.keyboard.press("Enter");
      await expect(card.getByText(code.title)).toBeVisible();
      await looks("row-open");
    }
    // The phone's project is light.
    if (isMobile) {
      await page.emulateMedia({ colorScheme: "dark" });
      await looks(`${name}-at-night`);
    }

    await atEachSize(page, (at) => expectNoSidewaysScroll(page, at));
  });
