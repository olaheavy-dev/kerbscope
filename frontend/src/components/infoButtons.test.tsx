import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RecallCard } from "@/components/chat/RecallCard";
import { SimilarCard } from "@/components/chat/SimilarCard";
import { CompareQuestions } from "@/components/CompareView";
import { RightsTool } from "@/components/RightsTool";
import type { ModelRecall, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { formatDate } from "@/lib/vehicles/dates";
import { modelRecallsTitle, RECALL_HEADLINES, carRecall } from "@/lib/vehicles/recalls";
import { sellerQuestions } from "@/lib/vehicles/sellerQuestions";

// An explanation may go behind an info button, and a detail behind "View details" or a closed row. No fact may
// get lost on the way, and what a person needs in order to be safe may never be behind the button (#374).
// This makes every state of a card, and looks for each fact: in view, or one press away.

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-27T12:00:00Z") });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const flat = (text: string) => text.replace(/\s+/g, " ").trim();

/** What a person sees in this part of the page, with nothing pressed. */
function inView(part: Element): string {
  const copy = part.cloneNode(true) as Element;
  copy
    .querySelectorAll("[popover], dialog:not([open]), details:not([open]) > :not(summary)")
    .forEach((hidden) => hidden.remove());
  // Two blocks side by side are two texts.
  copy.querySelectorAll("*").forEach((element) => element.append(" "));
  return flat(copy.textContent);
}
const behindButtons = (part: Element) =>
  [...part.querySelectorAll("[popover]")].map(({ textContent }) => flat(textContent));

/** Everything that one press shows: an explanation, a closed row, or a window with what is in view there. */
function onePress(part: HTMLElement): string {
  const rows = [...part.querySelectorAll("details")].map(({ textContent }) => flat(textContent));
  const windows = within(part)
    .queryAllByRole("button")
    .filter((button) => button.getAttribute("aria-haspopup") === "dialog")
    .map((button) => {
      fireEvent.click(button);
      const open = part.querySelector("dialog[open]")!;
      const shown = [inView(open), ...behindButtons(open)].join(" ");
      expect(open.querySelectorAll("[popover]").length).toBeLessThanOrEqual(2);
      (open as HTMLDialogElement).close();
      return shown;
    });
  return [...behindButtons(part), ...rows, ...windows].join(" ");
}

/** The answer, a warning, a limit, a price, a date, a source, or help with a field. */
const NEVER_BEHIND =
  /do not drive|not driven|not (?:been )?checked|could not|sample data|test data|£|\d{1,2} [A-Z][a-z]+ \d{4}|private (?:sale|seller)|section \d|licence|legal advice|\b(?:choose|enter|type)\b/i;

function checkButtons(part: Element) {
  expect(part.querySelectorAll("[popover]").length).toBeLessThanOrEqual(2);
  for (const text of behindButtons(part)) expect(text).not.toMatch(NEVER_BEHIND);
}

it("knows every info button by name, so a new one is weighed against the rule", () => {
  const src = join(process.cwd(), "src");
  const names = readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".tsx") && !path.endsWith(".test.tsx"))
    .flatMap((path) => [
      ...readFileSync(join(src, path), "utf8").matchAll(/<InfoButton\b(?:\s+about="([^"]+)")?/g),
    ])
    // A name that is not plain text has no place in this list, so it fails.
    .map(([, name]) => name ?? "no plain name");
  // The five with a colon explain finance words. The owner approved their words and their place on 29 December 2026,
  // with the source behind the button: docs/design-review/2026-review/finance/NOTES.md.
  expect([...new Set(names)].sort()).toEqual([
    "About dealers",
    "About driving with a Major fault",
    "About: APR",
    "About: Dealer contribution",
    "About: Fee at the end",
    "About: Final balloon payment",
    "About: Total amount payable",
    "How we match recalls",
  ]);
});

const recall = (number: number, change: Partial<ModelRecall>): ModelRecall => ({
  number: `R/2021/${number}`,
  launchedOn: `2021-09-${number}`,
  listedFor: ["GOLF", "GOLF 8"],
  defect: `Part ${number} may come loose.`,
  remedy: `Tighten part ${number}.`,
  vehicleCount: 145 + number,
  saysDoNotDrive: false,
  hasBuildDates: true,
  ...change,
});
const DANGER = { saysDoNotDrive: true, remedy: "Do not use the car until it is repaired." };
const LONG = `The bolted joint ${"of the pull rod and the brake pedal ".repeat(14)}may come loose.`;
const LISTS: Record<string, Partial<ModelRecall>[]> = {
  "one recall": [{}],
  "one recall for one car, with no fix": [{ vehicleCount: 1, remedy: undefined }],
  "one that says do not drive": [DANGER],
  "one that says do not drive, with no build dates": [{ ...DANGER, hasBuildDates: false }],
  "one that says do not drive, in many words": [{ ...DANGER, defect: LONG }],
  "one of three that says do not drive": [DANGER, {}, { hasBuildDates: false }],
  "all of four that say do not drive": [DANGER, DANGER, DANGER, { ...DANGER, defect: LONG }],
  "three with no such words": [{ defect: LONG }, { remedy: LONG }, { vehicleCount: null }],
};

const audit = (change: object): VehicleAuditResponse =>
  ({
    vehicle: {
      registrationNumber: "LD21 VWI",
      make: "VOLKSWAGEN",
      model: "GOLF LIFE",
      yearOfManufacture: 2021,
      fuelType: "PETROL",
      taxStatus: "Taxed",
      motStatus: "Valid",
      bodyArchetype: "hatchback",
    },
    motHistory: [],
    motHistoryRead: true,
    verification: { ulezStatus: "Compliant", clockingDetected: false, clockingFlags: [] },
    provenance: { vehicleSource: "mock", motSource: "mock" },
    ...change,
  }) as unknown as VehicleAuditResponse;

describe("the recalls card", () => {
  const states = [
    { recall: "Outstanding" },
    { recall: "NoneOutstanding" },
    { recall: "Unknown" },
    { recall: "Unknown", motHistoryRead: false },
  ];
  const cases = states.flatMap((state) => [
    ...Object.entries(LISTS).map(
      ([name, list]) =>
        [
          `${JSON.stringify(state)}, ${name}`,
          state,
          {
            status: "Ready",
            model: "GOLF",
            readOn: "2026-12-24",
            items: list.map((change, index) => recall(10 + index, change)),
          },
        ] as const,
    ),
    ...[
      { status: "Unavailable" },
      { status: "ModelNotFound" },
      { status: "Ready", model: "GOLF", readOn: "2026-12-24", items: [] },
    ].map((list) => [`${JSON.stringify(state)}, ${JSON.stringify(list)}`, state, list] as const),
  ]);

  it.each(cases)("loses no fact: %s", (_, state, modelRecalls) => {
    const car = audit({ ...state, modelRecalls });
    render(<RecallCard audit={car} number={1} />);
    const card = screen.getByRole("article");
    checkButtons(card);
    const shown = inView(card);
    const pressed = onePress(card);
    const isToFix = carRecall(car) === "to-fix";
    const items = ("items" in modelRecalls ? modelRecalls.items : []) as ModelRecall[];

    const visible = [
      RECALL_HEADLINES[carRecall(car)],
      "2021 Volkswagen Golf Life, LD21 VWI. Sample data, not a real car.",
      "GOV.UK",
      "You do not usually have to pay for a recall repair.",
    ];
    if (!isToFix) visible.push(modelRecallsTitle(car.modelRecalls), "Free, with the number plate.");
    const away: string[] = [];
    if (items.length > 0) {
      const about = ["Each one covers only some cars", "ne may be missing"];
      const source = [formatDate("2026-12-24"), "Open Government Licence v3.0"];
      (isToFix ? away : visible).push(...about, ...source);
      if (carRecall(car) === "none") visible.push("may have been fixed already");
      away.push("the car's model and build dates", "some recalls may not fit this car");
      away.push("The faults and fixes are in DVSA's own words");
    }
    for (const item of items) {
      const words = [item.defect, `Recalled ${formatDate(item.launchedOn)}`];
      if (item.vehicleCount) words.push(`${item.vehicleCount} vehicle`);
      if (!item.hasBuildDates) words.push("DVSA gives no build dates");
      if (item.saysDoNotDrive) words.push("DVSA's record says: do not drive");
      away.push(...words, `Number ${item.number}`, "DVSA lists it for: ");
      if (item.remedy) away.push(item.remedy);
      if (item.saysDoNotDrive) {
        if (isToFix) visible.push("DVSA's record says: do not drive. Find out which recall it is");
        else visible.push(...words, item.remedy!);
      }
    }
    for (const fact of visible) expect(shown).toContain(fact);
    for (const fact of away) expect(pressed).toContain(fact);
    // Another recall's fault has no place on the card.
    for (const item of items) if (!item.saysDoNotDrive) expect(shown).not.toContain(item.defect);
  });
});

describe("the rights window, before an answer", () => {
  it("keeps the short line about dealers in view, and the rest one press away", () => {
    const { container } = render(<RightsTool />);
    checkButtons(container);
    const shown = inView(container);
    for (const fact of [
      "Anyone who sells cars as a business.",
      "The day you collected it, or it was delivered.",
      "Your best guess is fine.",
      "If you paid in more than one way, choose finance (HP or PCP) first, then credit card.",
      "The first 30 days",
      "Up to six months",
      "After six months",
      "You bought the car mainly for a business.",
      "It is not legal advice",
    ]) {
      expect(shown).toContain(fact);
    }
    const pressed = onePress(container);
    for (const fact of [
      "A dealer is anyone who sells cars as a business, even from home or online, and even if the advert says private.",
      "You can return a faulty car and get all your money back.",
      "You can ask for a free repair or a replacement.",
      "The time limit for court is usually six years, or five years in Scotland.",
    ]) {
      expect(pressed).toContain(fact);
    }
    expect(screen.getByRole("radio", { name: "A dealer" })).toHaveAccessibleDescription(
      "Anyone who sells cars as a business.",
    );
  });

  it("shows no dealer time limits for a private sale", () => {
    const { container } = render(<RightsTool />);
    fireEvent.click(screen.getByRole("radio", { name: "A private seller" }));
    expect(inView(container)).not.toContain("The first 30 days");
  });
});

describe("the questions for two sellers", () => {
  const cars = [
    audit({}),
    audit({ recall: "Outstanding" }),
    audit({ motHistoryRead: false }),
    audit({ verification: { clockingDetected: true, clockingFlags: [] } }),
    audit({ vehicle: { ...audit({}).vehicle, taxStatus: "SORN", markedForExport: true } }),
  ].map((car, index) => ({
    ...car,
    vehicle: { ...car.vehicle, registrationNumber: `LD2${index} VWI` },
  }));
  const pairs = cars.flatMap((one) => cars.filter((two) => two !== one).map((two) => [one, two]));

  it("asks every question once, under the right heading, for every pair", () => {
    for (const pair of pairs as [VehicleAuditResponse, VehicleAuditResponse][]) {
      const { container, unmount } = render(<CompareQuestions pair={pair} />);
      const under = (heading: string) => {
        const found = screen.queryByRole("heading", { name: heading });
        if (!found) return [];
        const questions = within(found.closest("section")!).getAllByRole("listitem");
        return questions.map(({ textContent }) => textContent);
      };
      const both = under("Ask both sellers");
      for (const [index, car] of pair.entries()) {
        const own = under(`Ask the seller of the ${car.vehicle.registrationNumber}`);
        expect([...own, ...both].sort(), String(index)).toEqual(sellerQuestions(car).sort());
      }
      const all = [...container.querySelectorAll("li")].map(({ textContent }) => textContent);
      expect(new Set(all).size).toBe(all.length);
      // No heading without a question.
      container.querySelectorAll("section").forEach((part) => {
        expect(part.querySelectorAll("li").length).toBeGreaterThan(0);
      });
      unmount();
    }
  });
});

it("keeps the source of the similar cars in view, and how we count one press away", () => {
  const car = audit({
    similarCars: {
      status: "Ready",
      model: "TRANSIT",
      age: 5,
      year: 2025,
      tests: 46_327,
      failed: 5_537,
      allTests: 2_148_586,
      allFailed: 332_505,
      milesLow: 31_700,
      milesHigh: 57_200,
      parts: [{ part: "tyres", failed: 2_357 }],
      byAge: [],
    },
  });
  render(<SimilarCard audit={car} number={1} />);
  fireEvent.click(screen.getByRole("button", { name: "View details" }));
  const open = screen.getByRole("dialog");
  checkButtons(open);
  expect(inView(open)).toContain("How we count");
  expect(inView(open)).toContain(
    "Source: DVSA, anonymised MOT results 2025, under the Open Government Licence v3.0.",
  );
  expect(inView(open)).not.toContain("We leave out retests.");
  const pressed = onePress(open);
  for (const fact of [
    "cars and small vans (class 4)",
    "The tests are from England, Scotland and Wales.",
    "We leave out retests.",
    "Some Transit Customs may be in these figures",
    "We show nothing when there were fewer than 500 tests.",
  ]) {
    expect(pressed).toContain(fact);
  }
});
