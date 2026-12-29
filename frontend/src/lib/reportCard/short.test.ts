import { describe, expect, it } from "vitest";
import { reportCard, STATUS_WORDS, type ShortFact } from "@/lib/reportCard/card";
import {
  ARM,
  car,
  type Changes,
  DISC,
  everyCar,
  KINDS,
  motTest,
  TODAY,
} from "@/lib/reportCard/testing/cars";
import { isFixedDuringTest, latestFaults, failsBeforePass, namedItem } from "@/lib/vehicles/faults";
import { severityTone } from "@/lib/vehicles/severity";

const shortOf = (changes: Changes) => reportCard(car(changes), TODAY).short;
const lines = (facts: ShortFact[]) =>
  facts.map(({ title, status, text, source }) => [title, STATUS_WORDS[status], text, source]);
const names = (list: ShortFact["list"]) =>
  list?.items.map(({ number, name, grade }) => [number, name, grade]);

describe("the short card", () => {
  it("gives each fact of a clean car its own source and day", () => {
    const short = shortOf({});
    expect(short.list).toBeNull();
    expect(lines(short.facts)).toEqual([
      [
        "MOT validity",
        "Good",
        "Valid until 13 March 2027",
        "DVLA and DVSA, checked on 28 December 2026",
      ],
      ["Last MOT result", "Good", "Passed, with no faults listed", "DVSA test, 14 March 2026"],
      ["Mileage", "Good", "54,120 miles, no drop found", "DVSA test, 14 March 2026"],
      [
        "Tax and ULEZ",
        "Good",
        "Taxed. Meets the ULEZ standard. Tax does not come with the car.",
        "DVLA, checked on 28 December 2026 (ULEZ worked out)",
      ],
    ]);
    expect(short.source).toContain("The picture is an illustration, not this car.");
  });

  it("says that ULEZ is worked out from DVLA's record, and marks test data after it", () => {
    const ulez = (vehicleSource?: string) =>
      shortOf({
        verification: { ulezStatus: "NotCompliant", ulezCompliant: false },
        ...(vehicleSource ? { provenance: { ...car({}).provenance!, vehicleSource } } : {}),
      }).facts.find(({ title }) => title === "ULEZ")!.source;
    expect(ulez()).toBe("Worked out from DVLA's record, checked on 28 December 2026");
    expect(ulez("live-uat")).toBe(
      "Worked out from DVLA's record (test data), checked on 28 December 2026",
    );
  });

  it("keeps the grade of each item of a failed test, also when all of them are advisories", () => {
    const { facts } = shortOf({
      motHistory: [
        motTest("2026-03-12", { result: "FAILED", defects: [DISC, ARM] }),
        motTest("2026-03-14", { defects: [] }),
      ],
    });
    const failed = facts.find(({ title }) => title === "Failed test")!;
    expect(failed.list!.items.map(({ grade }) => grade)).toEqual(["Advisory", "Advisory"]);
  });

  it("lists the items under the answer that asks about them, by their short names", () => {
    const short = shortOf(KINDS["two items to watch"]!);
    expect(names(short.list)).toEqual([
      [1, "Front left suspension pin or bush worn", null],
      [2, "Front brake discs worn or scored", null],
    ]);
    const last = short.facts.find(({ title }) => title === "Last MOT result")!;
    expect(last).toMatchObject({
      status: "ask",
      text: "Passed, with 2 items to watch",
      list: null,
    });
    expect(short.pins.map(({ number }) => number).sort()).toEqual([1, 2]);
  });

  it("puts the most serious items first, with their grades, and says how many are missing", () => {
    const { list, pins } = shortOf(KINDS["many faults"]!);
    expect(list!.items).toHaveLength(6);
    expect(list!.items.map(({ grade }) => grade).slice(0, 4)).toEqual([
      "Dangerous",
      "Major",
      "Minor",
      "Advisory",
    ]);
    expect(list!.more).toBe("6 more items are not shown here: 6 advisory.");
    const shown = new Set(list!.items.map(({ number }) => number));
    expect(pins.every(({ number }) => shown.has(number))).toBe(true);
  });

  it("keeps the items beside their test when the answer is about the mileage", () => {
    const { list, facts } = shortOf(KINDS["a mileage drop and dangerous faults"]!);
    expect(list).toBeNull();
    expect(facts.slice(0, 2).map(({ title, status }) => [title, status])).toEqual([
      ["Last MOT result", "problem"],
      ["Mileage", "problem"],
    ]);
    expect(names(facts[0]!.list)![0]).toEqual([
      2,
      "Front right brake hose damaged and likely to fail",
      "Dangerous",
    ]);
    expect(facts[1]!.text).toContain("from 45,080 on 14 March 2025 to 30,100 on 14 March 2026");
  });

  it.each([
    [
      "DVLA has the later day",
      { vehicle: { motExpiryDate: "2027-03-20" } },
      "DVLA, checked on 28 December 2026",
    ],
    ["only DVSA has it", { vehicle: { motExpiryDate: null } }, "DVSA test, 14 March 2026"],
    ["DVLA says it is not valid", KINDS["a failed MOT"]!, "DVLA, checked on 28 December 2026"],
    ["DVSA gave no answer", KINDS["no answer from DVSA"]!, "DVLA, checked on 28 December 2026"],
    [
      "a date worked out from DVLA's month",
      KINDS["a new car with no MOT"]!,
      "DVLA and DVSA, checked on 28 December 2026",
    ],
    [
      "a first date from DVSA",
      { ...KINDS["a new car with no MOT"]!, motTestDueDate: "2028-06-15" },
      "DVSA, checked on 28 December 2026",
    ],
  ] as [string, Changes, string][])(
    "names the record behind the MOT when %s",
    (_, changes, source) => {
      expect(shortOf(changes).facts.find(({ title }) => title === "MOT validity")!.source).toBe(
        source,
      );
    },
  );

  it("gives no source where no record was read", () => {
    const { facts } = shortOf(KINDS["no answer from DVSA"]!);
    expect(facts.filter(({ source }) => source === null).map(({ title }) => title)).toEqual([
      "Last MOT result",
      "Mileage",
    ]);
  });

  it.each([
    ["mock", "mock", "DVLA, checked"],
    ["live-uat", "live", "DVLA (test data), checked"],
    ["unconfigured", "live", "DVLA (source not known), checked"],
  ])("says so when DVLA's record is %s", (vehicleSource, motSource, start) => {
    const { facts, source } = shortOf({ provenance: { vehicleSource, motSource } });
    expect(facts.at(-1)!.source!.startsWith(start)).toBe(true);
    if (vehicleSource === "mock") expect(source).toMatch(/^Sample data, not a real car\./);
  });
});

/** What is only in the whole report, which the window and the PDF show. The plan has the same list. */
const LEFT_TO_THE_REPORT = [
  /^It passed (?:both|all \d+) tests on record\.$/,
  /^About [\d,]+ miles a year, with no drop\.$/,
  /^Tax is due on .*\.$/,
  /^The reason\.$/,
];
/** The same fact in fewer words. */
const IN_FEWER_WORDS: [whole: RegExp, short: (found: RegExpExecArray) => string][] = [
  [/^It passed on .*\.$/, () => "Passed, with"],
  [/^It failed on .*\.$/, () => "Failed, with"],
  [/^The result of the test on .* is not recorded\.$/, () => "Result not recorded, with"],
  [/^The tester listed no faults\.$/, () => "with no faults listed"],
  [
    /^The tester listed no faults that were still there\.$/,
    () => "with no faults that were still there",
  ],
  [/^The tester noted (.*)\.$/, ([, found]) => `with ${found}`],
  [/^The tester recorded (.*)\.$/, ([, found]) => `with ${found} recorded`],
  [/^From (.*)\.$/, ([, days]) => days!],
  [/^([\d,]+ miles) (?:at the last reading|on .*)\.$/, ([, miles]) => miles!],
  [/^The tax does not come with the car, so .*\.$/, () => "Tax does not come with the car"],
  [/^The car meets the standard for .*\.$/, () => "Meets the ULEZ standard"],
  [
    /^We do not know if it meets the standard for .*\.$/,
    () => "We do not know if it meets the ULEZ standard",
  ],
];

it("has every fact and warning of the whole report, but for the ones that the plan names", () => {
  let count = 0;
  // One look at the end, not one for each car: this many of them is slow on a busy computer.
  const lost: string[] = [];
  for (const [name, audit] of everyCar()) {
    count++;
    const card = reportCard(audit, TODAY);
    const { facts, list } = card.short;
    const missing: string[] = [];
    if (
      facts.map((one) => one.title + one.status).join() !==
      card.rows.map((one) => one.title + one.status).join()
    )
      missing.push("a row");
    card.rows.forEach((row, index) => {
      const { text, source } = facts[index]!;
      const said = `${text} ${source ?? ""}`;
      for (const sentence of row.text
        .match(/[^.]+(?:\.(?!\s|$)[^.]+)*\./g)!
        .map((part) => part.trim())) {
        if (LEFT_TO_THE_REPORT.some((one) => one.test(sentence))) continue;
        const [, short] = IN_FEWER_WORDS.find(([whole]) => whole.test(sentence)) ?? [];
        const [whole] = IN_FEWER_WORDS.find(([one]) => one.test(sentence)) ?? [];
        const wanted = short ? short(whole!.exec(sentence)!) : sentence.replace(/\.$/, "");
        if (!said.includes(wanted)) missing.push(`${row.title}: ${sentence}`);
      }
      const day = /^It (?:passed|failed) on (.*?)\./.exec(row.text)?.[1];
      if (row.title === "Last MOT result" && day && !source?.endsWith(day))
        missing.push("the day of the test");
    });

    // A "Good" beside the last test must not hide what the tester fixed or could not see.
    const latest = audit.motHistory.at(-1);
    const last = facts.find(({ title }) => title === "Last MOT result");
    const isFixed = latest?.defects.some(isFixedDuringTest);
    const isHidden = latest?.defects.some(({ note }) => note === "PartNotSeen");
    if (last && isFixed && !/1 fault was fixed/.test(last.text)) missing.push("a fixed fault");
    if (last && isHidden && !/could not see 1 part/.test(last.text)) missing.push("a hidden part");

    // Every open item is there by name, or counted by its grade. A serious one is never behind a lesser one.
    const lists = [list, ...facts.map((fact) => fact.list)].filter((one) => one !== null);
    const open = latestFaults(audit.motHistory).filter((fault) => !isFixedDuringTest(fault));
    const failed = failsBeforePass(audit.motHistory)?.items.map(namedItem) ?? [];
    const counted = lists.flatMap(({ more }) => [
      ...(more?.split(": ")[1]?.matchAll(/(\d+) /g) ?? []),
    ]);
    const shown = lists.flatMap(({ items }) => items);
    if (
      shown.length + counted.reduce((sum, [, one]) => sum + Number(one), 0) !==
      open.length + failed.length
    )
      missing.push("an item");
    for (const { items, more } of lists) {
      const firstMild = items.findIndex(({ isSerious }) => !isSerious);
      if (firstMild >= 0 && items.slice(firstMild).some(({ isSerious }) => isSerious))
        missing.push("order");
      if (firstMild >= 0 && /major|dangerous/.test(more ?? "")) missing.push("a serious item");
    }
    for (const fault of [...open, ...failed].filter(
      ({ severity }) => severityTone(severity) === "danger",
    ))
      if (!shown.some((one) => one.name === fault.name && one.grade === fault.label))
        missing.push(fault.name);
    if (missing.length > 0) lost.push(`${name}: ${missing.join(", ")}`);
  }
  expect(lost).toEqual([]);
  expect(count).toBeGreaterThan(5000);
  // About one second alone. The usual limit of five is too short when other suites run beside it.
}, 30_000);
