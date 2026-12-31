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

const code = {
  number: 1,
  factId: "obd.code",
  names: "P0420",
  saysNoAnswer: true,
  code: {
    title: "Fault code P0420",
    text: "Catalyst System Efficiency Below Threshold (Bank 1).",
    source: "SAE J2012 / ISO 15031-6 generic OBD-II DTC",
  },
  guide: null,
};

/** The rule on tyres as our own file has it. */
const LUMPS = "Lumps, bulges and tears";
const file = readFileSync(
  join(__dirname, "../../backend/data/rag-seed/mot-manual/dvsa-mot-tyres.md"),
  "utf8",
);
const section = file.split(/^## /m).find((part) => part.startsWith("[MOT 5.2.3]"))!;
const [full = "", ...parts] = section
  .slice(section.indexOf("\n"))
  .replace(/\n+### More of the rule\n+/, "\n\n")
  .split(/^### In short: /m);
const tyre = {
  number: 1,
  factId: "source.1",
  names: "lump",
  saysNoAnswer: false,
  code: null,
  guide: {
    factId: "source.1",
    words: [
      {
        title: LUMPS,
        words: parts
          .find((part) => part.startsWith(LUMPS))!
          .split("\n\n")
          .at(-2)!
          .trim(),
      },
    ],
    fullText: full.trim(),
    where: /^where: (.+)$/m.exec(file)![1]!,
    citation: {
      sectionRef: "MOT 5.2.3",
      title: section.slice("[MOT 5.2.3] ".length, section.indexOf("\n")),
      canonicalUrl: /^canonical_url: (.+)$/m.exec(file)![1]!,
      licence: "OGL-3.0",
    },
  },
};
const BRAKES =
  "MOT 1.1.14 (Brake discs and drums), Open Government Licence v3.0: A brake disc or drum fails the MOT for wear only when it is significantly and obviously worn.";

/** What the real server says about its made-up car. journeys/earlier-question.spec.ts asks it. */
const car = {
  intro: null,
  car: { registrationNumber: "YP17 KRI", yearOfManufacture: 2017, make: "FORD", model: "FIESTA" },
  lines: [
    {
      id: "mot.defects",
      tone: "attention",
      title: "Advisories at the last MOT",
      text: null,
      items: [{ text: "Nearside front brake disc worn, but not seriously weakened", note: null }],
    },
  ],
  sources: "Source: DVSA MOT history.",
};

interface Example {
  first: string;
  quote?: string;
  then: string;
  earlier: (typeof code | typeof tyre) & { comesFirst: boolean };
  card?: typeof car;
}
const LUMP = "theres a lump in the side of my tyre";
const EXAMPLES: Record<string, Example> = {
  code: {
    first: "engine light is on, reader says P0420. what is it",
    then: "is that dangerous?",
    earlier: { ...code, comesFirst: true },
  },
  guide: { first: LUMP, then: "is that dangerous?", earlier: { ...tyre, comesFirst: true } },
  // The records of the open car stay under it.
  car: {
    first: LUMP,
    then: "is that dangerous?",
    earlier: { ...tyre, comesFirst: true },
    card: car,
  },
  row: {
    first: "I have had it checked by two garages who do not agree, and now my reader says P0420",
    quote: "“…agree, and now my reader says P0420”",
    then: "would that disc be worn too much?",
    earlier: { ...code, comesFirst: false },
  },
};

const answer = (summary: string, earlier: object | null = null, card: object | null = null) => ({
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
  card,
});

async function ask(page: Page, { first, then, earlier, card }: Example) {
  await page.route("**/api/v1/vehicles/sample-cars", (route) =>
    route.fulfill({ json: { plates: [] } }),
  );
  await page.route("**/api/v1/assistant/stream", (route) =>
    route.fulfill({
      json:
        route.request().postDataJSON().message === first
          ? answer(code.code.text)
          : answer(earlier.comesFirst ? TITLE : BRAKES, earlier, card),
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
    const size = page.viewportSize()!;
    const card = await ask(page, example);
    const row = card.locator("details").filter({ hasText: TITLE });
    if (name === "row") {
      await expect(card.getByText(code.code.title)).toBeHidden();
      await expect(row).toContainText(example.quote!);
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
      await expect(card.getByText(code.code.title)).toBeVisible();
      await looks("row-open");
    }
    if (name === "code" || name === "row") {
      // The smallest phone with letters of double the size: every word is whole.
      await page.setViewportSize({ width: 320, height: 800 });
      const letters = (fontSize: string) =>
        page.evaluate((value) => void (document.documentElement.style.fontSize = value), fontSize);
      await letters("200%");
      if (isMobile) await looks(`${name}-large-letters`);
      await letters("");
      await page.setViewportSize(size);
    }
    // The phone's project is light.
    if (isMobile) {
      await page.emulateMedia({ colorScheme: "dark" });
      await looks(`${name}-at-night`);
    }

    await atEachSize(page, (at) => expectNoSidewaysScroll(page, at));
  });
