import { shortNames } from "@/lib/compare/checks";
import type { CarPair } from "@/lib/compare/pair";
import { carRows } from "@/lib/reportCard/card";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { hasUnreadNewerMot } from "@/lib/vehicles/buyerAnswer";
import { currentPass, saysNotValid, todayInUk, wasMotHistoryRead } from "@/lib/vehicles/checks";
import { failsBeforePass, isFixedDuringTest, latestFaults } from "@/lib/vehicles/faults";
import { carRecall } from "@/lib/vehicles/recalls";
import { motResultTone, severityTone } from "@/lib/vehicles/severity";

interface Car {
  audit: VehicleAuditResponse;
  rows: ReturnType<typeof carRows>;
  /** "the Fiesta Zetec", or only the plate. */
  name: string;
  /** The faults on the last MOT that were still there after the test. */
  open: ReturnType<typeof latestFaults>;
}

/** One thing that a buyer must know about a car: it is bad, or we do not know. */
interface Concern {
  /** "minor" says nothing about safety or the record, so it gives way to a serious one. */
  level: "serious" | "unsure" | "minor";
  one: string;
  /** The words when both cars have it. Empty when only one car can. */
  both: string;
}

/** One sentence, about both cars (null), or about the first (0) or the second (1). */
interface Said {
  about: 0 | 1 | null;
  text: string;
}
const ofBoth = (text: string): Said => ({ about: null, text });

const start = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const ZONE = "London's Ultra Low Emission Zone";

/** Everything bad or not known about one car, most serious first. The text says each one, or the plan names why not. */
function concernsOf({ audit, rows, name, open }: Car, other: Car, today: string): Concern[] {
  const { vehicle, motHistory } = audit;
  const list: Concern[] = [];
  const add = (level: Concern["level"], one: string, both: string) =>
    list.push({ level, one: start(one), both });

  if (rows.mileage.status === "problem") {
    add(
      "serious",
      `The mileage of ${name} went down between two MOTs.`,
      "The mileage of both cars went down between two MOTs.",
    );
  }
  const latest = motHistory.at(-1);
  const isNewerUnread = hasUnreadNewerMot(audit);
  const isFail = latest && motResultTone(latest.result) === "fail";
  const isInvalid = rows.mot.status === "problem";
  if (isFail && isInvalid && !isNewerUnread) {
    add(
      "serious",
      `${name} failed its last MOT and has no valid MOT.`,
      "Both cars failed their last MOT, and neither has a valid MOT.",
    );
  } else {
    if (isFail) {
      add(
        "serious",
        isNewerUnread
          ? `The last MOT that we could read for ${name} was a fail.`
          : `${name} failed its last MOT.`,
        isNewerUnread
          ? "The last MOT that we could read for each car was a fail."
          : "Both cars failed their last MOT.",
      );
    } else if (open.some(({ severity }) => severityTone(severity) === "danger")) {
      const which = isNewerUnread ? "MOT that we could read" : "MOT";
      add(
        "serious",
        `${name} has a serious fault on its last ${which}.`,
        `Both cars have a serious fault on their last ${which}.`,
      );
    }
    if (isInvalid) add("serious", `${name} has no valid MOT.`, "Neither car has a valid MOT.");
  }
  if (audit.recall === "Outstanding") {
    add(
      "serious",
      `${name} has a safety recall that still needs fixing.`,
      "Both cars have a safety recall that still needs fixing.",
    );
  } else if (other.audit.recall === "Outstanding" && carRecall(audit) !== "none") {
    add("unsure", `We do not know if ${name} has a recall to fix.`, "");
  }

  if (!wasMotHistoryRead(audit)) {
    add(
      "unsure",
      `We could not read the MOT tests of ${name}.`,
      "We could not read the MOT tests of either car.",
    );
  } else if (!latest) {
    add(
      "unsure",
      `There are no MOT tests on record for ${name}.`,
      "There are no MOT tests on record for either car.",
    );
  }
  if (isNewerUnread) {
    add(
      "unsure",
      `DVLA shows a newer MOT for ${name} that we could not read.`,
      "DVLA shows a newer MOT for each car that we could not read.",
    );
  }
  if (latest && motResultTone(latest.result) === "unknown") {
    add(
      "unsure",
      `The result of the last MOT of ${name} is not recorded.`,
      "The result of the last MOT is not recorded for either car.",
    );
  }
  if (open.some(({ severity }) => severityTone(severity) === "neutral")) {
    add(
      "unsure",
      `The record does not say how serious a fault on ${name} is.`,
      "The record does not say how serious a fault on each car is.",
    );
  }
  const failed = failsBeforePass(motHistory);
  if (failed) {
    const tests = failed.tests === 1 ? "a test" : `${failed.tests} tests`;
    add(
      "unsure",
      `${name} failed ${tests} before it passed.`,
      `Both cars failed ${tests} before they passed.`,
    );
  }
  if (currentPass(audit, today) && saysNotValid(vehicle.motStatus)) {
    add(
      "unsure",
      `DVLA and DVSA disagree about the MOT of ${name}.`,
      "DVLA and DVSA disagree about the MOT of each car.",
    );
  } else if (latest && !isNewerUnread && rows.mot.status === "unknown") {
    add(
      "unsure",
      `We do not know if the MOT of ${name} is valid.`,
      "We do not know if the MOT of either car is valid.",
    );
  }
  // Without any tests, the words above say why.
  if (latest && rows.mileage.status === "unknown") {
    add(
      "unsure",
      `We could not check the mileage of ${name}.`,
      "We could not check the mileage of either car.",
    );
  }
  if (vehicle.markedForExport) {
    add("unsure", `${name} is marked for export.`, "Both cars are marked for export.");
  } else if (vehicle.markedForExport !== false && other.audit.vehicle.markedForExport) {
    add("unsure", `DVLA does not say if ${name} is marked for export.`, "");
  }

  const tax = vehicle.taxStatus.toLowerCase();
  if (tax === "sorn")
    add(
      "minor",
      `${name} is declared off the road (SORN).`,
      "Both cars are declared off the road (SORN).",
    );
  else if (rows.tax.status === "cost")
    add("minor", `${name} is not taxed.`, "Neither car is taxed.");
  else if (rows.tax.status !== "good")
    add("minor", `We are not sure if ${name} is taxed.`, "We are not sure if either car is taxed.");
  if (rows.ulez.status === "cost")
    add("minor", `You pay to drive ${name} in ${ZONE}.`, `You pay to drive either car in ${ZONE}.`);
  else if (rows.ulez.status === "unknown") {
    add(
      "minor",
      `We are not sure if you pay to drive ${name} in ${ZONE}.`,
      `We are not sure if you pay to drive either car in ${ZONE}.`,
    );
  }
  return list;
}

/** What both cars share once, then each car's own, with the worst car first. */
function sayConcerns(one: readonly Concern[], two: readonly Concern[]): Said[] {
  const inBoth = new Set(
    one
      .filter(({ both }) => both && two.some((other) => other.both === both))
      .map(({ both }) => both),
  );
  const own = (list: readonly Concern[], about: 0 | 1): Said[] =>
    list.filter(({ both }) => !inBoth.has(both)).map((concern) => ({ about, text: concern.one }));
  const isTwoWorse =
    !one.some(({ level }) => level === "serious") && two.some(({ level }) => level === "serious");
  return [
    ...[...inBoth].map(ofBoth),
    ...(isTwoWorse ? [...own(two, 1), ...own(one, 0)] : [...own(one, 0), ...own(two, 1)]),
  ];
}

const MONTH_MS = 30.4 * 86_400_000;
/** Two readings further apart than this can turn round which car has fewer miles today. */
const MAX_MONTHS_APART = 3;

function ageAndMiles([one, two]: readonly [Car, Car]): Said[] {
  const said: Said[] = [];
  const [yearOne, yearTwo] = [one, two].map(({ audit }) => audit.vehicle.yearOfManufacture);
  let newer: Car | null = null;
  if (yearOne && yearTwo) {
    const years = Math.abs(yearOne - yearTwo);
    newer = years === 0 ? null : yearOne > yearTwo ? one : two;
    if (years === 0) said.push(ofBoth(`Both cars are from ${yearOne}.`));
    // "1 year newer" could be one month, so the two years stand there instead.
    if (years === 1) {
      said.push(
        ofBoth(`${start(one.name)} was made in ${yearOne}, and ${two.name} in ${yearTwo}.`),
      );
      newer = null;
    }
  } else if (!yearOne && !yearTwo) {
    said.push(ofBoth("We do not know what year either car was made."));
  } else {
    said.push({
      about: yearOne ? 1 : 0,
      text: `We do not know what year ${(yearOne ? two : one).name} was made.`,
    });
  }

  const last = [one, two].map(({ audit }) => audit.motHistory.findLast((t) => t.odometerAvailable));
  const [first, second] = last;
  // A figure that is not checked, or old, is never used to make a car look better.
  const canCompare = [one, two].every(
    ({ audit, rows }) => rows.mileage.status === "good" && !hasUnreadNewerMot(audit),
  );
  const gap = first && second ? first.odometerMiles - second.odometerMiles : 0;
  const fewer = canCompare && gap !== 0 ? (gap < 0 ? one : two) : null;
  const age = newer ? `is ${Math.abs(yearOne! - yearTwo!)} years newer` : "";
  if (!fewer) return newer ? [...said, ofBoth(`${start(newer.name)} ${age}.`)] : said;

  const months =
    Math.abs(Date.parse(first!.completedDate) - Date.parse(second!.completedDate)) / MONTH_MS;
  const miles = `has ${Math.abs(gap).toLocaleString("en-GB")} fewer miles on record${
    months > MAX_MONTHS_APART
      ? `, but the readings are about ${Math.round(months)} months apart`
      : ""
  }`;
  if (newer === fewer) return [...said, ofBoth(`${start(fewer.name)} ${age} and ${miles}.`)];
  if (newer) said.push(ofBoth(`${start(newer.name)} ${age}.`));
  return [...said, ofBoth(`${start(fewer.name)} ${miles}.`)];
}

const things = (count: number) => (count === 1 ? "1 thing" : `${count} things`);
const lastMotNoted = ({ audit, open, name }: Car): string =>
  `The last MOT${hasUnreadNewerMot(audit) ? " that we could read" : ""} noted ${open.length === 0 ? "nothing" : things(open.length)} to ask about on ${name}.`;

/** A sentence for each car that has one. */
const aboutEach = (
  cars: readonly [Car, Car],
  say: (car: Car, index: 0 | 1) => string | null,
): Said[] =>
  ([0, 1] as const).flatMap((about) => {
    const text = say(cars[about], about);
    return text ? [{ about, text }] : [];
  });

function thingsToAsk(cars: readonly [Car, Car]): Said[] {
  // "None" is said only for a clear pass with nothing newer.
  const isClear = ({ audit }: Car) =>
    motResultTone(audit.motHistory.at(-1)?.result ?? "") === "pass" && !hasUnreadNewerMot(audit);
  const [one, two] = cars;
  if (cars.every(isClear)) {
    if (one.open.length === two.open.length) {
      return [
        ofBoth(
          one.open.length === 0
            ? "The last MOT noted nothing to ask about on either car."
            : `The last MOT noted ${things(one.open.length)} to ask about on each car.`,
        ),
      ];
    }
    const [more, less] = one.open.length > two.open.length ? [one, two] : [two, one];
    return [
      ofBoth(
        `The last MOT noted ${things(more.open.length)} to ask about on ${more.name}, and ${less.open.length === 0 ? "none" : things(less.open.length)} on ${less.name}.`,
      ),
    ];
  }
  return aboutEach(cars, (car) => (isClear(car) || car.open.length > 0 ? lastMotNoted(car) : null));
}

/**
 * How the cars differ, in plain words. When one has a serious problem, the good and the neutral
 * facts go, so nothing softens it. Costs and the year then stay in the checks on the page. It never
 * says which car to buy.
 */
function sentences(pair: CarPair, today: string): Said[] {
  const names = shortNames(pair);
  const cars = pair.map((audit, index) => ({
    audit,
    rows: carRows(audit, today),
    name: names[index] === audit.vehicle.registrationNumber ? names[index] : `the ${names[index]}`,
    open: latestFaults(audit.motHistory).filter((fault) => !isFixedDuringTest(fault)),
  })) as [Car, Car];
  const one = concernsOf(cars[0], cars[1], today);
  const two = concernsOf(cars[1], cars[0], today);

  if (![...one, ...two].some(({ level }) => level === "serious")) {
    return [...ageAndMiles(cars), ...thingsToAsk(cars), ...sayConcerns(one, two)];
  }
  const major = [one, two].map((list) => list.filter(({ level }) => level !== "minor")) as [
    Concern[],
    Concern[],
  ];
  return [
    ...sayConcerns(...major),
    ...aboutEach(cars, (car) => (car.open.length > 0 ? lastMotNoted(car) : null)),
    ...aboutEach(cars, ({ name }, index) =>
      major[index].length === 0 ? `We found nothing that serious on ${name}.` : null,
    ),
  ];
}

/** All of it as one text. */
export const howTheyDiffer = (pair: CarPair, today = todayInUk()): string =>
  sentences(pair, today)
    .map(({ text }) => text)
    .join(" ");

/** The same words in short lines: what is about both cars, then one line for each car, the worst first. */
export function differenceLines(
  pair: CarPair,
  today = todayInUk(),
): { both: string; each: string[] } {
  const said = sentences(pair, today);
  const about = (which: Said["about"]) =>
    said
      .filter((one) => one.about === which)
      .map(({ text }) => text)
      .join(" ");
  const order = new Set(said.flatMap((one) => (one.about === null ? [] : [one.about])));
  return { both: about(null), each: [...order].map(about) };
}
