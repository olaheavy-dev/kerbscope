import { shortNames } from "@/lib/compare/checks";
import type { CarPair } from "@/lib/compare/pair";
import { carRows } from "@/lib/reportCard/card";
import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { hasUnreadNewerMot } from "@/lib/vehicles/buyerAnswer";
import { todayInUk, wasMotHistoryRead } from "@/lib/vehicles/checks";
import { failsBeforePass, isFixedDuringTest, latestFaults } from "@/lib/vehicles/faults";
import { motResultTone } from "@/lib/vehicles/severity";

type Rows = ReturnType<typeof carRows>;
interface Car {
  audit: VehicleAuditResponse;
  rows: Rows;
  /** "the Fiesta Zetec", or only the plate. */
  name: string;
}

const start = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const things = (count: number) =>
  count === 0 ? "none" : count === 1 ? "1 thing" : `${count} things`;

/** Why we cannot say how the last MOT went, or null when we can. */
function motUnknown({ audit, name }: Car): string | null {
  if (!wasMotHistoryRead(audit)) return `We could not read the MOT tests of ${name}.`;
  const latest = audit.motHistory.at(-1);
  if (!latest) return `There are no MOT tests on record for ${name}.`;
  if (hasUnreadNewerMot(audit)) return `DVLA shows a newer MOT for ${name} that we could not read.`;
  return motResultTone(latest.result) === "unknown"
    ? `The result of the last MOT of ${name} is not recorded.`
    : null;
}

function mileageProblems(cars: readonly [Car, Car]): string[] {
  const dropped = cars.filter(({ rows }) => rows.mileage.status === "problem");
  if (dropped.length === 2) return ["The mileage of both cars went down between two MOTs."];
  if (dropped.length === 0) return [];
  const other = cars.find((car) => car !== dropped[0])!;
  return [
    `The mileage of ${dropped[0]!.name} went down between two MOTs.`,
    other.rows.mileage.status === "good"
      ? `No drop was found on ${other.name}.`
      : `We could not check the mileage of ${other.name}.`,
  ];
}

type MotTrouble = "failed" | "not valid" | "serious";
const TROUBLE: Record<MotTrouble, { one: string; both: string }> = {
  failed: { one: "failed its last MOT", both: "Both cars failed their last MOT." },
  "not valid": { one: "has no valid MOT", both: "Neither car has a valid MOT." },
  serious: {
    one: "has a serious fault on its last MOT",
    both: "Both cars have a serious fault on their last MOT.",
  },
};

function troubleOf({ audit, rows }: Car): MotTrouble | null {
  const latest = audit.motHistory.at(-1);
  if (latest && motResultTone(latest.result) === "fail") return "failed";
  if (rows.mot.status === "problem") return "not valid";
  return rows.lastMot?.status === "problem" ? "serious" : null;
}

function motProblems(cars: readonly [Car, Car]): string[] {
  const [one, two] = cars.map(troubleOf);
  if (one && one === two) return [TROUBLE[one].both];
  // The car with the problem comes first.
  const ordered = one ? cars : [...cars].reverse();
  return ordered.flatMap((car) => {
    const trouble = troubleOf(car);
    if (trouble) return [`${start(car.name)} ${TROUBLE[trouble].one}.`];
    if (!one && !two) return [];
    return [motUnknown(car) ?? `${start(car.name)} passed its last MOT.`];
  });
}

function ageAndMiles(cars: readonly [Car, Car]): string[] {
  const [one, two] = cars;
  const said: string[] = [];
  const [yearOne, yearTwo] = cars.map(({ audit }) => audit.vehicle.yearOfManufacture);
  const years = yearOne && yearTwo ? Math.abs(yearOne - yearTwo) : null;
  const newer = years ? (yearOne! > yearTwo! ? one : two) : null;
  const age = `${years} ${years === 1 ? "year" : "years"} newer`;

  // A figure that we could not check is never used to make a car look better.
  const canCompare = cars.every(({ rows }) => rows.mileage.status === "good");
  const [milesOne, milesTwo] = cars.map(
    ({ audit }) => audit.motHistory.findLast((test) => test.odometerAvailable)?.odometerMiles ?? 0,
  ) as [number, number];
  const fewer = canCompare && milesOne !== milesTwo ? (milesOne < milesTwo ? one : two) : null;
  const miles = `has ${Math.abs(milesOne - milesTwo).toLocaleString("en-GB")} fewer miles on record`;

  if (newer && newer === fewer) {
    said.push(`${start(newer.name)} is ${age} and ${miles}.`);
  } else {
    if (newer) said.push(`${start(newer.name)} is ${age}.`);
    if (years === 0) said.push(`Both cars are from ${yearOne}.`);
    if (fewer) said.push(`${start(fewer.name)} ${miles}.`);
  }
  for (const car of cars) {
    // Without any tests, the sentence on the MOT says why.
    if (car.rows.mileage.status !== "good" && car.audit.motHistory.length > 0) {
      said.push(`We could not check the mileage of ${car.name}.`);
    }
  }
  return said;
}

function lastMots(cars: readonly [Car, Car]): string[] {
  const counted = cars
    .filter((car) => !motUnknown(car))
    .map(({ audit, name }) => ({
      name,
      count: latestFaults(audit.motHistory).filter((fault) => !isFixedDuringTest(fault)).length,
    }));
  const said: string[] = [];
  const [first, second] = [...counted].sort((a, b) => b.count - a.count);
  if (first && second && first.count === second.count) {
    said.push(
      first.count === 0
        ? "The last MOT noted nothing to ask about on either car."
        : `The last MOT noted ${things(first.count)} to ask about on each car.`,
    );
  } else if (first) {
    said.push(
      `The last MOT noted ${first.count === 0 ? "nothing" : things(first.count)} to ask about on ${first.name}${second ? `, and ${things(second.count)} on ${second.name}` : ""}.`,
    );
  }
  said.push(...cars.map(motUnknown).filter((text) => text !== null));

  const failed = cars.filter(({ audit }) => failsBeforePass(audit.motHistory));
  if (failed.length === 2) said.push("Both cars failed a test before they passed.");
  else if (failed[0]) said.push(`${start(failed[0].name)} failed a test before it passed.`);
  return said;
}

function otherDifferences(cars: readonly [Car, Car]): string[] {
  const marked = cars.filter(({ rows }) => rows.marked);
  const pays = cars.filter(({ rows }) => rows.ulez.status === "cost");
  return [
    ...(marked.length === 1 ? [`${start(marked[0]!.name)} is marked for export.`] : []),
    ...(pays.length === 1
      ? [`You pay to drive ${pays[0]!.name} in London's Ultra Low Emission Zone.`]
      : []),
  ];
}

/**
 * The main difference in plain words. A problem comes alone, so nothing softens it. It never says
 * which car to buy, and what we do not know is said, never left to look good.
 */
export function howTheyDiffer(pair: CarPair, today = todayInUk()): string {
  const names = shortNames(pair);
  const cars = pair.map((audit, index) => ({
    audit,
    rows: carRows(audit, today),
    name: names[index] === audit.vehicle.registrationNumber ? names[index] : `the ${names[index]}`,
  })) as [Car, Car];
  const problems = [...mileageProblems(cars), ...motProblems(cars)];
  return (
    problems.length > 0
      ? problems
      : [...ageAndMiles(cars), ...lastMots(cars), ...otherDifferences(cars)]
  ).join(" ");
}
