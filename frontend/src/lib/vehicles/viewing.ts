import type { VehicleAuditResponse } from "@/lib/vehicles/auditClient";
import { todayInUk } from "@/lib/vehicles/checks";
import { formatDate } from "@/lib/vehicles/dates";
import { type FaultPart, isFixedDuringTest, latestFaults } from "@/lib/vehicles/faults";
import { plainPlate } from "@/lib/vehicles/plate";
import { severityTone } from "@/lib/vehicles/severity";

// What to look at when a buyer goes to see the car. Code writes every line. The checks of the logbook and
// the VIN are GOV.UK's.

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

const LOOK: Record<Exclude<FaultPart, "other">, string> = {
  brakes:
    "Brake firmly on a quiet road. The car should stop straight, with no grinding or shaking.",
  tyres: "Look across the whole width of every tyre, inner edge too.",
  suspension: "Drive over a rough road and listen for knocks.",
  lights: "Try every light, with someone outside to look.",
  glass: "Look at the windscreen for chips and cracks, and try the wipers and washers.",
  mirrors: "Look at each mirror, and try to adjust it.",
  engine: "Look at the ground under the parked car for drips.",
  exhaust: "Listen to the exhaust when the engine starts.",
  body: "Look under the car and at the sills for rust. Take a torch.",
};

/** For a part that is only tried by driving, when the car must not be driven. */
const NOT_DRIVEN = "Do not drive it yet. Ask for the bill for this repair, and a new MOT pass.";

/** This car's own record first. "isMotValid" is false too when we cannot tell. */
export function viewingChecks(
  audit: VehicleAuditResponse,
  isMotValid: boolean,
): {
  own: ViewingCheck[];
  any: ViewingCheck[];
} {
  const latest = audit.motHistory.at(-1);
  const own: ViewingCheck[] = [];
  const faults = latestFaults(audit.motHistory).filter((fault) => !isFixedDuringTest(fault));
  const mayDrive =
    isMotValid && faults.every(({ severity }) => severityTone(severity) !== "danger");
  const look = (part: Exclude<FaultPart, "other">) =>
    !mayDrive && (part === "brakes" || part === "suspension") ? NOT_DRIVEN : LOOK[part];
  for (const { part, name } of faults) {
    if (part === "other") {
      own.push({
        id: `${latest!.completedDate}-${name}`,
        text: "Ask to see this item from the last MOT.",
        why: name,
      });
      continue;
    }
    const id = `${latest!.completedDate}-${part}`;
    const known = own.find((check) => check.id === id);
    if (known) known.why += `; ${name}`;
    else own.push({ id, text: look(part), why: name });
  }
  for (const check of own) check.why = `On the last MOT: ${check.why}.`;

  const read = audit.motHistory.findLast(({ odometerAvailable }) => odometerAvailable);
  if (read) {
    own.push({
      id: `${read.completedDate}-miles`,
      text: `The dial shows ${read.odometerMiles.toLocaleString("en-GB")} miles or more.`,
      why: `That was the reading at the MOT on ${formatDate(read.completedDate)}.`,
    });
  }
  return {
    own,
    any: [
      {
        id: "logbook",
        text: "The logbook (V5C) has a “DVL” watermark, and its details match the car.",
        why: "The seller should show you the real one, not a photo.",
      },
      {
        id: "vin",
        text: "The VIN on the car matches the logbook.",
        why: "The VIN is the car's own number, stamped on its body.",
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

function readAll(): Ticks {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "{}");
    return saved && typeof saved === "object" && !Array.isArray(saved) ? (saved as Ticks) : {};
  } catch {
    return {};
  }
}

export function readTicks(registration: string): string[] {
  const ticks = readAll()[plainPlate(registration)];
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
    return true;
  } catch {
    return false;
  }
}
