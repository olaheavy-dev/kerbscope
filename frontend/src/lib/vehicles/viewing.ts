import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { resolveMileageStatus, todayInUk } from "@/lib/vehicles/checks";
import { formatDate } from "@/lib/vehicles/dates";
import { type FaultPart, isFixedDuringTest, latestFaults } from "@/lib/vehicles/faults";
import { plainPlate } from "@/lib/vehicles/plate";

// What to look at when a buyer goes to see the car. Code writes every line. The checks of the logbook,
// the VIN and the engine number are GOV.UK's.

export const BUYING_CHECKS_URL = "https://www.gov.uk/checks-when-buying-a-used-car";

/** The logbook's date when it is from the last 3 months. A car's first logbook is no news. */
export function newLogbook(
  { dateOfLastV5CIssued: issued, monthOfFirstRegistration: first }: VehicleAuditResponse["vehicle"],
  today = todayInUk(),
): string | null {
  if (!issued || !/^\d{4}-\d{2}-\d{2}$/.test(issued) || issued > today) return null;
  const from = monthsBefore(today, 3);
  if (issued < from) return null;
  return first && first >= from.slice(0, 7) ? null : issued;
}

function monthsBefore(day: string, months: number): string {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(year, month - months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 - months, Math.min(date, last)))
    .toISOString()
    .slice(0, 10);
}

export const logbookQuestion = (issued: string) =>
  `Why did DVLA issue a new logbook on ${formatDate(issued)}?`;

export interface ViewingCheck {
  id: string;
  text: string;
  why: string;
}

/** For a part that people try by driving, when the car must not be driven. */
const ASK = {
  brakes: "Ask what was done to the brakes, and see the bill.",
  suspension: "Ask what was done to the suspension, and see the bill.",
};

const LOOK: Record<Exclude<FaultPart, "other">, string> = {
  brakes:
    "Brake firmly on a quiet road. The car should stop straight, with no grinding or shaking.",
  tyres: "Look at each wheel, and across the whole width of its tyre, inner edge too.",
  suspension: "Drive over a rough road and listen for knocks.",
  lights: "Try every light, with someone outside to look.",
  glass: "Look at the windscreen for chips and cracks, and try the wipers and washers.",
  mirrors: "Look at each mirror, and try to adjust it.",
  engine: "Look at the ground under the parked car for drips.",
  exhaust: "Listen to the exhaust when the engine starts.",
  body: "Look under the car and at the sills for rust. Take a torch.",
};

/** Why the car must not be driven yet. The first one that is true counts. */
export type NoDrive = "faults" | "recall" | "no-mot" | "mot-unclear" | "not-taxed" | "tax-unclear";

const NO_DRIVE: Record<NoDrive, readonly [text: string, why: string]> = {
  faults: [
    "Do not drive it until the serious faults are fixed and it has passed an MOT.",
    "The last MOT found at least one.",
  ],
  recall: [
    "Do not drive it until the safety recall is fixed.",
    "DVSA's record shows one that still needs fixing.",
  ],
  "no-mot": [
    "Do not drive it on the road until it has a valid MOT.",
    "The records do not show one.",
  ],
  "mot-unclear": [
    "Check that it has a valid MOT before you drive it.",
    "We could not tell from the records.",
  ],
  "not-taxed": [
    "Do not drive it on the road until it is taxed.",
    "DVLA's record says that it is not taxed, or is off the road (SORN).",
  ],
  "tax-unclear": [
    "Check that it is taxed before you drive it.",
    "We could not tell from the records.",
  ],
};

/** This car's own record first. With a reason in "noDrive", no line says to drive it. */
export function viewingChecks(
  audit: VehicleAuditResponse,
  noDrive: NoDrive | null,
): { own: ViewingCheck[]; any: ViewingCheck[] } {
  const latest = audit.motHistory.at(-1);
  const own: ViewingCheck[] = [];
  if (noDrive) {
    const [text, why] = NO_DRIVE[noDrive];
    own.push({ id: `drive-${noDrive}`, text, why });
  }
  latestFaults(audit.motHistory).forEach((fault, index) => {
    if (isFixedDuringTest(fault)) return;
    const { part, name } = fault;
    const why = `On the last MOT: ${name}.`;
    // The ticks stay in the browser, so an id has a place in the list and no words of the record.
    const place = `${latest!.completedDate}-${part}`;
    if (part === "other") {
      // The name is in the line itself, so the reason does not say it again.
      own.push({
        id: `${place}-${index}`,
        text: `Ask to see this: ${name.replace(/\.$/, "")}.`,
        why: "It is on the last MOT.",
      });
      return;
    }
    const isAsked = noDrive !== null && (part === "brakes" || part === "suspension");
    const id = isAsked ? `${place}-ask` : place;
    const known = own.find((check) => check.id === id);
    if (known) known.why = `${known.why.slice(0, -1)}; ${name}.`;
    else own.push({ id, text: isAsked ? ASK[part] : LOOK[part], why });
  });

  const read = audit.motHistory.findLast(({ odometerAvailable }) => odometerAvailable);
  if (read) {
    const highest = Math.max(
      ...audit.motHistory.map((test) => (test.odometerAvailable ? test.odometerMiles : 0)),
    );
    own.push({
      id: `${read.completedDate}-miles`,
      text: `The dial shows ${read.odometerMiles.toLocaleString("en-GB")} miles or more.`,
      why:
        highest > read.odometerMiles && resolveMileageStatus(audit) === "flagged"
          ? `That was the reading on ${formatDate(read.completedDate)}. An earlier MOT recorded ${highest.toLocaleString("en-GB")} miles.`
          : `That was the reading at the MOT on ${formatDate(read.completedDate)}.`,
    });
  }
  return {
    own,
    any: [
      ...(noDrive
        ? []
        : [
            {
              id: "insured",
              text: "You are insured to drive it, before a test drive.",
              why: "You must have insurance to drive on a road.",
            },
          ]),
      {
        id: "logbook",
        text: "The logbook (V5C) has a “DVL” watermark, and its details match the car.",
        why: "The seller should show you the real one, not a photo.",
      },
      {
        // Not "vin": a tick kept from before was for the VIN alone.
        id: "vin-and-engine",
        text: "The VIN and the engine number match the logbook.",
        why: "The VIN is the car's own number, stamped on its body. The engine number is the engine's own number.",
      },
      {
        id: "cold",
        text: "The engine is cold before you start it.",
        why: "A warm engine can hide a problem.",
      },
      {
        id: "lights",
        text: "The warning lights go out after the engine starts.",
        why: "Ask about any light that stays on.",
      },
    ],
  };
}

const KEY = "kerbscope-viewing";
/** The oldest car goes when there are more. */
const MOST_CARS = 10;

type Ticks = Record<string, string[]>;

/** For a browser that keeps nothing: the ticks last until the page closes. */
const unkept = new Map<string, string[]>();

function readAll(): Ticks {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "{}");
    return saved && typeof saved === "object" && !Array.isArray(saved) ? (saved as Ticks) : {};
  } catch {
    return {};
  }
}

export function readTicks(registration: string): string[] {
  const plate = plainPlate(registration);
  const ticks = unkept.get(plate) ?? readAll()[plate];
  return Array.isArray(ticks) ? ticks.filter((id) => typeof id === "string") : [];
}

/** False when the browser cannot keep them, so the page can say so. */
export function saveTicks(registration: string, ids: readonly string[]): boolean {
  const plate = plainPlate(registration);
  const cars = Object.entries(readAll()).filter(([car]) => car !== plate);
  if (ids.length > 0) cars.push([plate, [...ids]]);
  try {
    if (cars.length === 0) window.localStorage.removeItem(KEY);
    else
      window.localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(cars.slice(-MOST_CARS))));
    unkept.delete(plate);
    return true;
  } catch {
    unkept.set(plate, [...ids]);
    return false;
  }
}
