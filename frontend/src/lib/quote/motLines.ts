import { type End, type Place, type Side, placeOf } from "@/components/car3d/place";
import type { MotTestRecord } from "@/lib/vehicles/auditClient";
import { type Fault, latestFaults, sameDayRetest } from "@/lib/vehicles/faults";

// Compares the lines of a garage quote with the faults on the last MOT. It reads only the words, so
// the same quote always gives the same answer, and anything doubtful is "unclear".

/** Longer names come first, because each name found is taken out before the next one is looked for. */
const PARTS: [family: string, part: string, words: RegExp][] = [
  ["lights", "brake light", /\b(?:brake|stop)[\s-]?(?:lamp|light)s?\b/g],
  ["lights", "plate light", /\b(?:registration|number)[\s-]plate (?:lamp|light)s?\b/g],
  ["lights", "headlight", /\bhead[\s-]?(?:lamp|light)s?\b|\b(?:dipped|main) beams?\b/g],
  ["lights", "fog light", /\bfog[\s-]?(?:lamp|light)s?\b/g],
  ["lights", "indicator", /\bindicators?\b/g],
  ["bearings", "wheel bearing", /\bwheel[\s-]bearings?\b/g],
  ["wipers", "wiper", /\bwipers?(?:[\s-](?:blade|arm)s?)?\b/g],
  ["wipers", "washer", /\b(?:screen)?wash(?:er)?s?\b/g],
  ["brakes", "handbrake", /\b(?:hand|parking)[\s-]?brakes?\b/g],
  ["brakes", "brake fluid", /\bbrake fluid\b/g],
  ["brakes", "brake hose", /\bbrake[\s-](?:hose|pipe|line)s?\b/g],
  ["brakes", "brake disc", /\b(?:dis[ck]|rotor)s?\b/g],
  ["brakes", "brake pad", /\bpads?\b/g],
  ["brakes", "brake drum", /\bdrums?\b/g],
  ["brakes", "brake shoe", /\bshoes?\b/g],
  ["brakes", "brake caliper", /\bcall?ipers?\b/g],
  ["tyres", "tyre", /\bt[yi]res?\b/g],
  ["suspension", "ball joint", /\bball[\s-]?joints?\b/g],
  [
    "suspension",
    "anti-roll bar",
    /\b(?:drop|stabili[sz]er)[\s-]links?\b|\banti[\s-]?roll[\s-]bars?\b/g,
  ],
  ["suspension", "shock absorber", /\bshock[\s-]?absorbers?\b|\bshocks?\b|\bdampers?\b|\bstruts?\b/g],
  [
    "suspension",
    "suspension arm",
    /\bwishbones?\b|\b(?:control|suspension|track control)[\s-]arms?\b/g,
  ],
  ["suspension", "suspension bush", /\bbush(?:es|ings?)?\b/g],
  ["suspension", "spring", /\bsprings?\b/g],
  ["steering", "track rod", /\b(?:track|tie)[\s-]rods?(?:[\s-]ends?)?\b/g],
  ["steering", "steering rack", /\bsteering racks?\b/g],
  ["driveshaft", "driveshaft", /\bdrive[\s-]?shafts?\b|\bcv\b|\bconstant velocity\b/g],
  ["exhaust", "catalytic converter", /\bcatalytic converters?\b|\bcatalysts?\b/g],
  ["exhaust", "particulate filter", /\bdpf\b|\bparticulate filters?\b/g],
  ["exhaust", "oxygen sensor", /\b(?:oxygen|lambda|o2)[\s-]sensors?\b/g],
  ["windscreen", "windscreen", /\bwind[\s-]?screens?\b/g],
  ["mirrors", "mirror", /\bmirrors?\b/g],
  ["seat belts", "seat belt", /\bseat[\s-]?belts?\b/g],
  ["number plates", "number plate", /\b(?:number|registration)[\s-]plates?\b/g],
  ["battery", "battery", /\bbatter(?:y|ies)\b/g],
  ["horn", "horn", /\bhorns?\b/g],
  ["body", "sill", /\bsills?\b/g],
  ["body", "subframe", /\bsub[\s-]?frames?\b/g],
];

/** Words that name an area of the car, but no part of it. */
const AREAS: [family: string, words: RegExp][] = [
  ["lights", /\b(?:lamp|light|bulb)s?\b/g],
  ["brakes", /\bbrak(?:es?|ing)\b|\blinings?\b/g],
  ["suspension", /\bsuspension\b/g],
  ["steering", /\bsteering\b/g],
  ["exhaust", /\bexhausts?\b|\bsilencers?\b|\bemissions?\b/g],
  ["engine", /\bengine\b|\boil\b|\bcoolant\b/g],
];
const CORROSION = /\bcorro\w+|\brust\w*|\bweld\w*/;

/** A car has one of these at each wheel, so a match needs the right end. */
const AT_EACH_WHEEL = new Set(["brakes", "tyres", "suspension", "bearings", "driveshaft"]);
/** One for the whole car, although the others in its area are at each wheel. */
const ONE_ONLY = new Set(["handbrake", "brake fluid"]);

interface Reading {
  /** Each area named, with its parts. No parts means that only the area is named. */
  areas: Map<string, Set<string>>;
  place: Place;
  /** "Front and rear", or all four. */
  isBothEnds: boolean;
  /** More than one, such as "discs" or "a pair", so it covers both sides. */
  isPlural: boolean;
}

function read(text: string, zone = ""): Reading {
  const areas = new Map<string, Set<string>>();
  let rest = text.toLowerCase().replace(/’/g, "'");
  let isPlural = /\b(?:pair|set|both)\b|\bx\s?[2-4]\b|\b[2-4]\s?x\b/.test(rest);
  const isBothEnds =
    (/\bfront\b/.test(rest) && /\brear\b/.test(rest)) ||
    /\b(?:all|x) ?(?:4|four)\b|\b(?:4|four) ?x?\b(?= (?:new )?t[yi]res)/.test(rest);
  for (const [family, part, words] of PARTS) {
    rest = rest.replace(words, (found) => {
      areas.set(family, (areas.get(family) ?? new Set()).add(part));
      if (found.endsWith("s")) isPlural = true;
      return " ";
    });
  }
  for (const [family, words] of AREAS) {
    if (rest.search(words) >= 0 && !areas.has(family)) areas.set(family, new Set());
  }
  // "Brake pipe corroded" is about the pipe. Corrosion alone is about the body.
  if (areas.size === 0 && CORROSION.test(rest)) areas.set("body", new Set());
  return { areas, place: placeOf(zone, text), isBothEnds, isPlural };
}

type Agreement = "same" | "different" | "unclear";

function compareEnd(line: Reading, fault: Reading, isAtWheel: boolean): Agreement {
  if (line.isBothEnds) return "same";
  const ends: (End | null)[] = [line.place.end, fault.place.end];
  if (ends.every(Boolean)) return ends[0] === ends[1] ? "same" : "different";
  return isAtWheel ? "unclear" : "same";
}

function compareSide(line: Reading, fault: Reading): Agreement {
  const wanted: Side | "both" | null = fault.place.side;
  const { side } = line.place;
  if (wanted === "both" || side === "both" || side === wanted) return "same";
  if (side && wanted) return "different";
  // One side is named and the other text is silent. More than one part covers both sides.
  return wanted && line.isPlural ? "same" : "unclear";
}

function compare(line: Reading, fault: Reading): Agreement {
  let best: Agreement = "different";
  for (const [family, parts] of line.areas) {
    const recorded = fault.areas.get(family);
    if (!recorded) continue;
    const shared = [...parts].filter((part) => recorded.has(part));
    const isAreaOnly = parts.size === 0 || recorded.size === 0;
    if (shared.length === 0 && !isAreaOnly) continue;

    const isOneOnly = shared.length > 0 && shared.every((part) => ONE_ONLY.has(part));
    const places = isOneOnly
      ? []
      : [compareEnd(line, fault, AT_EACH_WHEEL.has(family)), compareSide(line, fault)];
    if (places.includes("different")) continue;
    if (!isAreaOnly && !places.includes("unclear")) return "same";
    best = "unclear";
  }
  return best;
}

export interface MotLine {
  text: string;
  /** "unread" means that the words name no part that we know. */
  kind: "matched" | "unclear" | "none" | "unread";
  faults: Fault[];
}

export interface MotLines {
  lines: MotLine[];
  /** Recorded, but no line of the quote seems to be about it. */
  notOnQuote: Fault[];
}

/** The last MOT's faults. After a same-day retest, also what the failed test listed. */
export function lastMotFaults(history: readonly MotTestRecord[]): Fault[] {
  const latest = history.at(-1);
  const retest = sameDayRetest(history);
  if (!latest || !retest) return latestFaults(history);
  return latestFaults([
    ...history.slice(0, -1),
    { ...latest, defects: [...latest.defects, ...retest.items] },
  ]);
}

export function compareWithMot(texts: readonly string[], faults: readonly Fault[]): MotLines {
  const recorded = faults.map((fault) => ({ fault, reading: read(fault.text, fault.zone) }));
  const lines = texts.map((text): MotLine => {
    const line = read(text);
    if (line.areas.size === 0) return { text, kind: "unread", faults: [] };
    const found = (wanted: Agreement) =>
      recorded.filter(({ reading }) => compare(line, reading) === wanted).map(({ fault }) => fault);
    const same = found("same");
    if (same.length > 0) return { text, kind: "matched", faults: same };
    const unclear = found("unclear");
    return { text, kind: unclear.length > 0 ? "unclear" : "none", faults: unclear };
  });
  const shown = new Set(lines.flatMap((line) => line.faults));
  return { lines, notOnQuote: faults.filter((fault) => !shown.has(fault)) };
}
