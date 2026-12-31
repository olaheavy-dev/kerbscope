import { cleanup, fireEvent, render } from "@testing-library/react";
import { type ReactElement, useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CarDetails } from "@/components/chat/CarDetails";
import { CarResult } from "@/components/chat/CarResult";
import { RecallCard } from "@/components/chat/RecallCard";
import { ReportCardAnswer } from "@/components/chat/ReportCardAnswer";
import { QuoteCard, RightsCard } from "@/components/chat/ToolCards";
import { CompareCars, CompareRows } from "@/components/CompareView";
import { ReportCardView } from "@/components/ReportCardView";
import { OtherChecks } from "@/components/OtherChecks";
import { type CheckedQuote, QuoteResult } from "@/components/QuoteResult";
import type { components } from "@/lib/api/schema";
import { reportCard } from "@/lib/reportCard/card";
import type { MotTestRecord, VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import type { MileageStatus, UlezDisplayStatus } from "@/lib/vehicles/checks";
import type { CarRecall } from "@/lib/vehicles/recalls";

// Green says "good" (docs/decisions/0009), so it needs a check that ran and found nothing wrong. This
// shows every card in every state and collects what is green. "Not known", "not checked" and
// "nothing to compare" are never on a list here. A new good result must be added by name.

const summary = vi.hoisted(() => ({ current: {} }));
function Summary({ onSummary }: { onSummary: (summary: object) => void }) {
  useEffect(() => onSummary(summary.current), [onSummary]);
  return null;
}
vi.mock("@/components/QuoteTool", () => ({ QuoteTool: Summary }));
vi.mock("@/components/RightsTool", () => ({ RightsTool: Summary }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-27T12:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
});

/** The good results about a car, and the words that each card uses for them. */
const GOOD_RESULTS: [name: string, words: RegExp][] = [
  ["no problems", /No current problems on its official records/],
  ["MOT is valid", /^(?:MOT valid until|MOT is valid|MOT validity: Good)/],
  ["no faults on the last MOT", /^Last MOT result: Good/],
  ["a test was passed", /^Passed$/],
  ["no mileage drop", /^(?:Mileage, no drop found|No mileage drop found|Mileage: Good)/],
  ["taxed", /^(?:TaxedTax is due|TaxedThe tax|Tax: Good|Tax and ULEZ: Good)/],
  [
    "meets the ULEZ standard",
    /^(?:London's ULEZMeets|Meets the ULEZ|ULEZ: Good|Tax and ULEZ: Good)/,
  ],
  [
    "no recall to fix",
    /(?:None on DVSA's record|shows no recall that still needs fixing|^Recall: Good)/,
  ],
];

/** What each green part is about: its own words, or the first words around it. */
function greenParts(element: ReactElement): string[] {
  const { container } = render(element);
  // The large windows make their content when they open.
  container
    .querySelectorAll('button[aria-haspopup="dialog"]')
    .forEach((button) => fireEvent.click(button));
  const isGreen = (node: Element) =>
    [...node.attributes].some(({ value }) => value.includes("status-success"));
  const found = [...container.querySelectorAll("*")].filter(isGreen).map((node) => {
    let around: Element = node;
    while (!around.textContent?.trim() && around.parentElement) around = around.parentElement;
    const words = around.textContent!.trim();
    if (words !== "Good") return words;
    const row = around.closest("[data-check], [data-status], li")!;
    return `${row.querySelector("h3, span")!.textContent}: Good`;
  });
  cleanup();
  return [...new Set(found)];
}

/** The names of the good results. Green on anything else gives its words, so the test shows them. */
function goodResults(audit: VehicleAuditResponse): string[] {
  const names = greenParts(cardsOf(audit)).flatMap((words) => {
    const known = GOOD_RESULTS.filter(([, says]) => says.test(words)).map(([name]) => name);
    return known.length > 0 ? known : [`not on the list: ${words}`];
  });
  return [...new Set(names)].sort();
}

const test = (completedDate: string, more: Partial<MotTestRecord> = {}): MotTestRecord => ({
  testNumber: completedDate,
  completedDate,
  result: "PASSED",
  odometerMiles: 40_000,
  defects: [],
  expiryDate: null,
  odometerUnit: "mi",
  odometerAvailable: true,
  completedAtUtc: null,
  ...more,
});
const OLD = test("2025-03-14", { expiryDate: "2026-03-13" });
const NEW = test("2026-03-14", { odometerMiles: 50_000, expiryDate: "2027-03-13" });

type Changes = Partial<Omit<VehicleAuditResponse, "vehicle" | "verification">> & {
  vehicle?: Partial<VehicleAuditResponse["vehicle"]>;
  verification?: Partial<VehicleAuditResponse["verification"]>;
};
const car = ({ vehicle, verification, ...rest }: Changes): VehicleAuditResponse => ({
  vehicle: {
    registrationNumber: "YP17KRI",
    make: "FORD",
    model: "FIESTA",
    yearOfManufacture: 2017,
    colour: "SILVER",
    fuelType: "PETROL",
    engineCapacityCc: 998,
    co2Emissions: 99,
    euroStatus: "EURO 6",
    taxStatus: "Taxed",
    motStatus: "Valid",
    bodyArchetype: "hatchback",
    taxDueDate: "2027-03-01",
    motExpiryDate: "2027-03-13",
    dateOfLastV5CIssued: null,
    markedForExport: false,
    monthOfFirstRegistration: "2017-03",
    ...vehicle,
  },
  motHistory: [OLD, NEW],
  motHistoryRead: true,
  recall: "NoneOutstanding",
  verification: {
    ulezStatus: "Compliant",
    ulezCompliant: true,
    ulezReason: "",
    clockingDetected: false,
    clockingFlags: [],
    averageAnnualMiles: 10_000,
    ...verification,
  },
  provenance: { vehicleSource: "mock", motSource: "mock" },
  ...rest,
});

const nothing = () => {};
const other = (audit: VehicleAuditResponse, more: Partial<VehicleAuditResponse> = {}) => ({
  ...audit,
  ...more,
  vehicle: { ...audit.vehicle, registrationNumber: "AB12CDE" },
});
const cardsOf = (audit: VehicleAuditResponse) => (
  <>
    <CarResult
      audit={audit}
      busy={false}
      onAskFault={nothing}
      onCompare={nothing}
      onRecalls={nothing}
      onSimilar={nothing}
      onReportCard={nothing}
    />
    <CarDetails audit={audit} showsAnswer />
    <RecallCard audit={audit} number={1} />
    <ReportCardAnswer audit={audit} number={1} />
    <CompareCars pair={[audit, other(audit)]} />
    <CompareRows pair={[audit, other(audit)]} />
    {/* The row about recalls is there only when one of the two cars has one to fix. */}
    <CompareRows pair={[audit, other(audit, { recall: "Outstanding" })]} />
    <OtherChecks audit={audit} />
  </>
);

/** Each state of a check, and the good results that a car then loses. The rest of the car is good. */
type States<Name extends string> = Record<Name, [changes: Changes, loses: string[]]>;
const VERDICT = "no problems";
const VALID = "MOT is valid";
const LAST = "no faults on the last MOT";
const PASSED = "a test was passed";
const MILEAGE = "no mileage drop";
const TAX = "taxed";
const ULEZ = "meets the ULEZ standard";
const RECALL = "no recall to fix";

const MOT_STATES: States<string> = {
  "a pass": [{}, []],
  "a pass that DVLA does not show yet": [
    { vehicle: { motStatus: "Unknown", motExpiryDate: null } },
    [],
  ],
  "a pass, and DVLA says it is not valid": [
    { vehicle: { motStatus: "Not valid" } },
    [VERDICT, VALID],
  ],
  "a pass with an item to watch": [
    {
      motHistory: [
        OLD,
        { ...NEW, defects: [{ text: "Tyre worn", severity: "ADVISORY", zone: "front_left_tyre" }] },
      ],
    },
    [VERDICT, LAST],
  ],
  "a newer test that we could not read": [
    { vehicle: { motExpiryDate: "2027-09-01" } },
    [VERDICT, LAST],
  ],
  "a pass after a fail": [
    { motHistory: [OLD, { ...NEW, testNumber: "fail", result: "FAILED" }, NEW] },
    [VERDICT, LAST],
  ],
  "a fail": [
    { motHistory: [OLD, { ...NEW, result: "FAILED", expiryDate: null }] },
    [VERDICT, VALID, LAST],
  ],
  // DVLA still says that the MOT is valid.
  "a result that is not recorded": [
    { motHistory: [OLD, { ...NEW, result: "ABANDONED", expiryDate: null }] },
    [VERDICT, LAST],
  ],
  "a date that has passed": [
    {
      vehicle: { motStatus: "Not valid", motExpiryDate: "2026-03-13" },
      motHistory: [test("2024-03-14"), OLD],
    },
    [VERDICT, VALID],
  ],
  "no tests, and DVLA says valid": [{ motHistory: [] }, [VERDICT, LAST, PASSED, MILEAGE]],
  "no tests, and DVLA says nothing": [
    { motHistory: [], vehicle: { motStatus: "No details held by DVLA", motExpiryDate: null } },
    [VERDICT, VALID, LAST, PASSED, MILEAGE],
  ],
  "a history that we could not read": [
    {
      motHistory: [],
      motHistoryRead: false,
      recall: null,
      vehicle: { motStatus: "Unknown", motExpiryDate: null },
    },
    [VERDICT, VALID, LAST, PASSED, MILEAGE, RECALL],
  ],
};
const MILEAGE_STATES: States<MileageStatus> = {
  no_drop: [{}, []],
  flagged: [{ verification: { clockingDetected: true } }, [VERDICT, MILEAGE]],
  not_enough: [{ motHistory: [OLD, { ...NEW, completedDate: "2025-06-14" }] }, [VERDICT, MILEAGE]],
  not_checked: [{ motHistory: [], motHistoryRead: false }, [VERDICT, LAST, PASSED, MILEAGE]],
};
const ULEZ_STATES: States<UlezDisplayStatus> = {
  compliant: [{}, []],
  non_compliant: [
    { verification: { ulezStatus: "NotCompliant", ulezCompliant: false } },
    [VERDICT, ULEZ],
  ],
  probably_compliant: [{ verification: { ulezStatus: "ProbablyCompliant" } }, [ULEZ]],
  probably_non_compliant: [
    { verification: { ulezStatus: "ProbablyNotCompliant", ulezCompliant: false } },
    [VERDICT, ULEZ],
  ],
  unknown: [{ verification: { ulezStatus: "Unknown", ulezCompliant: false } }, [VERDICT, ULEZ]],
};
const RECALL_STATES: States<CarRecall> = {
  none: [{}, []],
  "to-fix": [{ recall: "Outstanding" }, [VERDICT, RECALL]],
  "not-said": [{ recall: null }, [RECALL]],
  "not-read": [
    { recall: null, motHistory: [], motHistoryRead: false },
    [VERDICT, LAST, PASSED, MILEAGE, RECALL],
  ],
};
const TAX_STATES: States<string> = {
  taxed: [{}, []],
  "taxed, with no date": [{ vehicle: { taxDueDate: null } }, []],
  "a date that has passed": [{ vehicle: { taxDueDate: "2026-11-01" } }, [VERDICT, TAX]],
  untaxed: [{ vehicle: { taxStatus: "Untaxed" } }, [VERDICT, TAX]],
  "off the road": [{ vehicle: { taxStatus: "SORN" } }, [VERDICT, TAX]],
  "not known": [{ vehicle: { taxStatus: "Unknown" } }, [VERDICT, TAX]],
};

describe.each([
  ["MOT", MOT_STATES],
  ["mileage", MILEAGE_STATES],
  ["ULEZ", ULEZ_STATES],
  ["recall", RECALL_STATES],
  ["tax", TAX_STATES],
])("the green on a car's cards, by %s", (_, states) => {
  it.each(Object.entries(states))("%s", (_state, [changes, loses]) => {
    const good = GOOD_RESULTS.map(([name]) => name).filter((name) => !loses.includes(name));
    expect(goodResults(car(changes))).toEqual(good.sort());
  });
});

it.each([
  ["no drop", 50_000, "accent-primary"],
  ["a drop", 30_000, "status-danger"],
])("draws the mileage of the report card with %s", (_, odometerMiles, last) => {
  const audit = car({ motHistory: [OLD, test("2025-09-14"), { ...NEW, odometerMiles }] });
  const card = reportCard(audit);
  const { container } = render(<ReportCardView card={card} showPlate={false} />);
  const chart = container.querySelector('[role="img"]')!;
  const colours = (part: string, name: string) =>
    [...chart.querySelectorAll(part)].map((node) => node.getAttribute(name));
  const blue = "var(--color-accent-primary)";
  expect(colours("line", "stroke")).toEqual([blue, `var(--color-${last})`]);
  expect(colours("circle", "fill")).toEqual([blue, blue, `var(--color-${last})`]);
  cleanup();
});

type Quote = components["schemas"]["QuoteCheckReport"];
const quote = (
  result: Quote["result"],
  stated: Partial<CheckedQuote["request"]>,
  gaps: Partial<Quote> = {},
): CheckedQuote => ({
  request: { vatMode: "Added", statedVatGbp: null, statedTotalGbp: null, lines: [], ...stated },
  report: {
    subtotalExVatGbp: 100,
    vatAmountGbp: 20,
    totalGbp: 120,
    vatDifferenceGbp: null,
    totalDifferenceGbp: null,
    result,
    ...gaps,
  } as Quote,
});
/** The look of the page, and the panel of the chat's card. */
const QUOTES = {
  Matches: [
    quote("Matches", { statedTotalGbp: 120 }, { totalDifferenceGbp: 0 }),
    "status-success",
    "bg-status-success-soft",
  ],
  WrongVat: [
    quote("WrongVat", { statedVatGbp: 25 }, { vatDifferenceGbp: 5 }),
    "status-warning",
    "bg-status-warning/10",
  ],
  WrongTotal: [
    quote("WrongTotal", { statedTotalGbp: 168 }, { totalDifferenceGbp: 48 }),
    "status-warning",
    "bg-status-warning/10",
  ],
  // We worked out a total, but there was none on the quote to compare it with.
  NoTotalGiven: [quote("NoTotalGiven", {}), "neutral", "bg-bg-tertiary"],
} satisfies Record<Quote["result"], [CheckedQuote, string, string]>;

describe("the colours of a quote", () => {
  it.each(Object.entries(QUOTES))("%s", (_, [checked, look, panel]) => {
    render(<QuoteResult quote={checked} headingRef={null} />);
    const heading = document.querySelector("h2")!;
    const border = heading.closest("section")!;
    const icon = heading.previousElementSibling!;
    const [line, ink] =
      look === "neutral"
        ? ["border-border-secondary", "text-text-secondary"]
        : [`border-${look}`, `text-${look}`];
    const coloursIn = (node: Element) =>
      node.getAttribute("class")!.match(/(?:border|text)-(?:status|accent|cta|text|border)-\S+/g);
    expect(coloursIn(border)).toEqual([line]);
    expect(coloursIn(icon)).toEqual([ink]);
    cleanup();

    summary.current = { isStarted: true, checking: false, failure: null, checked, mot: null };
    render(<QuoteCard number={1} />);
    expect(document.querySelector("article h2")!.parentElement).toHaveClass(panel);
    expect(document.querySelectorAll('[class*="status-success"]')).toHaveLength(
      look === "status-success" ? 1 : 0,
    );
    cleanup();
  });

  it("shows a tick only when a total was compared", () => {
    const tick = "m9 12 2 2 4-4";
    const hasTick = Object.entries(QUOTES).filter(([, [checked]]) => {
      const { container } = render(<QuoteResult quote={checked} headingRef={null} />);
      const has = container.innerHTML.includes(tick);
      cleanup();
      return has;
    });
    expect(hasTick.map(([result]) => result)).toEqual(["Matches"]);
  });
});

/** Green is for "checked and good". An answer about rights starts with a faulty car, so none is green. */
const RIGHTS = {
  ShortTermRightToReject: "bg-accent-soft",
  SixMonthRepairOrReplace: "bg-bg-tertiary",
  BeyondSixMonths: "bg-bg-tertiary",
  PrivateSaleExcluded: "bg-bg-tertiary",
} satisfies Record<components["schemas"]["CraTier"], string>;

describe("the colour of the rights card", () => {
  it.each(Object.entries(RIGHTS))("%s: %s, and never green", (tier, colour) => {
    const report = { tier, lastDayToReject: "2027-01-10", lastDayOfSixMonths: "2027-06-10" };
    const dealer = { seller: "Dealer", report, received: "2026-12-11", payment: "Card" };
    const checked =
      tier === "PrivateSaleExcluded" ? { seller: "Private" } : { ...dealer, today: "2026-12-27" };
    summary.current = { isStarted: true, checking: false, failure: null, checked };
    const { container } = render(<RightsCard number={1} />);
    expect(container.querySelector(`.${colour} h2, .${colour} h3`)).not.toBeNull();
    cleanup();
    expect(greenParts(<RightsCard number={1} />)).toEqual([]);
  });
});

it("knows every file that uses the green, so that a new one is added here", () => {
  const files = import.meta.glob<string>("/src/**/*.{ts,tsx}", {
    query: "?raw",
    import: "default",
    eager: true,
  });
  const green = Object.entries(files).filter(
    ([file, text]) => !/\.test\.tsx?$/.test(file) && text.includes("status-success"),
  );
  expect(green.map(([file]) => file.replace("/src/", "")).sort()).toEqual([
    "components/CarRecords.tsx",
    "components/ErrorReference.tsx",
    // FinanceCard.test.tsx checks which answers are green.
    "components/FinanceAnswer.tsx",
    "components/QuoteResult.tsx",
    "components/ReportCardView.tsx",
    // The ticks that say "Copied".
    "components/SellerQuestions.tsx",
    // The sign-in link is on its way.
    "components/account/SignInForm.tsx",
    // Its own test checks each tone, and AnswerCardsTests.cs which facts are good.
    "components/chat/CarAnswer.tsx",
    "components/chat/CarResult.tsx",
    "components/chat/CopySummary.tsx",
    "components/chat/cardClasses.ts",
    // The pass in the drawing of an MOT history.
    "components/guides/HistoryDrawing.tsx",
    "lib/vehicles/buyerAnswer.ts",
  ]);
});
