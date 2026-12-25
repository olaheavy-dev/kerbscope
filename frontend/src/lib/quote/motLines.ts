import { type Place, placeOf } from "@/components/car3d/place";
import type { MotTestRecord } from "@/lib/vehicles/auditClient";
import { type Fault, latestFaults, sameDayRetest } from "@/lib/vehicles/faults";

// Compares the lines of a garage quote with the faults on the last MOT. It reads only the words, so
// the same quote always gives the same answer. A match needs the same part in the same place, and
// anything doubtful is "unclear": a wrong "recorded" or "nothing recorded" could cost someone money.

/** Phrases where a part's name means something else. */
const OTHER_SENSES: [words: RegExp, instead: string][] = [
  [/\bwear (?:indicator|sensor)s?\b/g, " "],
  [/\b(?:engine )?(?:management|malfunction indicator) (?:lamp|light)s?\b/g, " engine "],
  [/\b(?:warning|indicator) (?:lamp|light)s? (?=on\b)|\bwarning (?:lamp|light)s?\b/g, " "],
  [/\b(?:key|fob|remote)s? batter(?:y|ies)\b/g, " "],
  // The name of a mirror, not a place.
  [/\brear[\s-]?view\b/g, " "],
];

/** Longer names come first, because each name found is taken out before the next one is looked for. */
const PARTS: [area: string, part: string, words: RegExp][] = [
  ["lights", "brake light", /\b(?:brake|stop)[\s-]?(?:lamp|light)s?\b/g],
  ["lights", "plate light", /\b(?:registration|number)[\s-]plate (?:lamp|light)s?\b/g],
  ["lights", "headlight", /\bhead[\s-]?(?:lamp|light)s?\b|\b(?:dipped|main) beams?\b/g],
  ["lights", "fog light", /\bfog[\s-]?(?:lamp|light)s?\b/g],
  ["lights", "indicator", /\b(?:direction )?indicators?\b/g],
  ["bearings", "wheel bearing", /\bwheel[\s-]bearings?\b/g],
  ["wipers", "wiper", /\b(?:wind[\s-]?screen )?wipers?(?:[\s-](?:blade|arm)s?)?\b/g],
  ["washers", "washer", /\b(?:wind[\s-]?screen |screen[\s-]?)?washers?\b|\bscreen[\s-]?wash\b/g],
  ["brakes", "handbrake", /\b(?:hand|parking)[\s-]?brakes?\b/g],
  ["brakes", "brake fluid", /\bbrake fluid\b/g],
  ["brakes", "brake hose", /\b(?:brake|flexi(?:ble)?)[\s-](?:brake )?hoses?\b/g],
  ["brakes", "brake pipe", /\bbrake[\s-]pipes?\b/g],
  ["brakes", "brake disc", /\b(?:dis[ck]|rotor)s?\b/g],
  ["brakes", "brake pad", /\bpads?\b|\bpad\(s\)/g],
  ["brakes", "brake drum", /\bdrums?\b/g],
  ["brakes", "brake shoe", /\bshoes?\b/g],
  ["brakes", "brake caliper", /\bcall?ipers?\b/g],
  [
    "tyre pressure",
    "tyre pressure sensor",
    /\btpms\b|\bt[yi]re pressure (?:monitor\w*|sensors?)\b/g,
  ],
  ["spare", "spare tyre", /\bspare (?:t[yi]re|wheel)s?\b/g],
  ["tyres", "tyre", /\bt[yi]res?\b/g],
  // Steering joints are here too, because a ball joint can belong to either.
  ["suspension", "track rod", /\b(?:track|tie)[\s-]rods?(?:[\s-]ends?)?\b/g],
  ["suspension", "steering rack", /\bsteering racks?\b/g],
  [
    "suspension",
    "anti-roll bar",
    /\b(?:drop|stabili[sz]er)[\s-]links?\b|\banti[\s-]?roll[\s-]bars?\b/g,
  ],
  [
    "suspension",
    "shock absorber",
    /\bshock[\s-]?absorbers?\b|\bshocks?\b|\bdampers?\b|\bstruts?\b/g,
  ],
  [
    "suspension",
    "suspension arm",
    /\bwishbones?\b|\b(?:control|suspension|track control|trailing|lower|upper)[\s-]arms?\b/g,
  ],
  ["suspension", "spring", /\bsprings?\b/g],
  ["suspension", "ball joint", /\bball[\s-]?joints?\b/g],
  ["suspension", "bush", /\bbush(?:es|ings?)?\b/g],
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
const AREAS: [area: string, words: RegExp][] = [
  ["lights", /\b(?:lamp|light|bulb)s?\b/],
  ["brakes", /\bbrak(?:es?|ing)\b|\blinings?\b|\bactuators?\b/],
  ["suspension", /\bsuspension\b|\bsteering\b/],
  ["exhaust", /\bexhausts?\b|\bsilencers?\b|\bemissions?\b/],
  ["engine", /\bengine\b|\boil\b|\bcoolant\b/],
  ["body", /\bweld\w*/],
];
const CORROSION = /\bcorro\w+|\brust\w*/;
const STRUCTURE =
  /\bprescribed area\b|\bmounting\b|\banchorage\b|\bstructur\w*|\bchassis\b|\bfloor\b/;

/** A car has one of these on each side, so silence about the side is a doubt. */
const ON_EACH_SIDE = new Set([
  "brakes",
  "tyres",
  "suspension",
  "bearings",
  "driveshaft",
  "lights",
  "mirrors",
  "seat belts",
  "body",
]);
/** One for the whole car, although the others in its area are at each wheel. */
const ONE_ONLY = new Set(["handbrake", "brake fluid", "steering rack", "plate light"]);
/** A joint or a bush belongs to another part, so alone it does not say which. */
const BELONGS_TO_ANOTHER = new Set(["ball joint", "bush"]);

/** One job on a line, or one part of a fault. */
interface Job {
  /** Each area named, with its parts. No parts means that only the area is named. */
  areas: Map<string, { parts: Set<string>; isPlural: boolean }>;
  place: Place;
  /** "Front and rear", or all four tyres. */
  isBothEnds: boolean;
}

function readJob(text: string): Job {
  let rest = text;
  for (const [words, instead] of OTHER_SENSES) rest = rest.replace(words, instead);
  const place = placeOf("", rest);
  const isCounted = /\b(?:pair|set|both)\b|\bx\s?[2-4]\b|\b[2-4]\s?x\b/.test(rest);
  const isFour = /\b(?:4|four)\b|\bx4\b|\b4x\b/.test(rest);
  const isCorroded = CORROSION.test(rest);

  const areas: Job["areas"] = new Map();
  for (const [area, part, words] of PARTS) {
    rest = rest.replace(words, (found) => {
      const known = areas.get(area) ?? { parts: new Set<string>(), isPlural: isCounted };
      known.parts.add(part);
      if (/s\)?$/.test(found)) known.isPlural = true;
      areas.set(area, known);
      return " ";
    });
  }
  const addArea = (area: string) => {
    if (!areas.has(area)) areas.set(area, { parts: new Set(), isPlural: isCounted });
  };
  for (const [area, words] of AREAS) if (words.test(rest)) addArea(area);
  // "Brake pipe corroded" is about the pipe. A corroded mounting is about the body too.
  if (isCorroded && (areas.size === 0 || STRUCTURE.test(rest))) addArea("body");

  const namesBothEnds = /\bfront\b/.test(text) && /\brear\b/.test(text) && place.end === null;
  const isAllTyres = isFour && place.end === null && place.side === null && areas.has("tyres");
  return { areas, place, isBothEnds: namesBothEnds || isAllTyres };
}

/** "Front discs and pads, nearside rear tyre" is three jobs, and the pads are at the front too. */
function readJobs(text: string): Job[] {
  const pieces = text
    .toLowerCase()
    .replace(/’/g, "'")
    .split(/([,;&+]|\s\/\s|\band\b|\bplus\b)/);
  const texts: string[] = [];
  let waiting = "";
  pieces.forEach((piece) => {
    waiting += piece;
    // A piece that names no part, such as "nearside and", goes with the next one.
    if (/^(?:[,;&+]|\s\/\s|and|plus)$/.test(piece) || readJob(piece).areas.size === 0) return;
    texts.push(waiting);
    waiting = "";
  });
  if (waiting.trim() && texts.length > 0) texts[texts.length - 1] += waiting;

  const jobs = texts.map(readJob);
  jobs.forEach((job, index) => {
    const before = jobs[index - 1];
    const hasNoPlace = job.place.end === null && job.place.side === null && !job.isBothEnds;
    if (before && hasNoPlace && [...job.areas.keys()].some((area) => before.areas.has(area))) {
      jobs[index] = { ...job, place: before.place, isBothEnds: before.isBothEnds };
    }
  });
  return jobs;
}

type Agreement = "same" | "unclear" | "different";

function compareParts(line: Set<string>, fault: Set<string>): Agreement {
  if (line.size === 0 || fault.size === 0) return "unclear";
  const shared = [...line].filter((part) => fault.has(part));
  if (shared.some((part) => !BELONGS_TO_ANOTHER.has(part))) return "same";
  if (shared.length > 0) return line.size === 1 && fault.size === 1 ? "same" : "unclear";
  const isLoose = (parts: Set<string>) => [...parts].every((part) => BELONGS_TO_ANOTHER.has(part));
  return isLoose(line) || isLoose(fault) ? "unclear" : "different";
}

function compareEnd(line: Job, fault: Job, isAtWheel: boolean): Agreement {
  if (line.isBothEnds || fault.isBothEnds) {
    return line.isBothEnds && !fault.isBothEnds && !fault.place.end ? "unclear" : "same";
  }
  if (line.place.end && fault.place.end) {
    return line.place.end === fault.place.end ? "same" : "different";
  }
  return line.place.end || fault.place.end || isAtWheel ? "unclear" : "same";
}

function compareSide(line: Job, fault: Job, isSided: boolean, isPlural: boolean): Agreement {
  const ours = line.place.side;
  const theirs = fault.place.side;
  if (ours && theirs) {
    return ours === theirs || ours === "both" || theirs === "both" ? "same" : "different";
  }
  // More than one part, or a fault on both sides, leaves no doubt about the side.
  if (ours === "both" || theirs === "both") return "same";
  if (!ours && isPlural) return "same";
  return ours || theirs || isSided ? "unclear" : "same";
}

/** "Nearside front, offside rear" does not cover the other two corners. */
const isMixed = ({ isBothEnds, place }: Job) => isBothEnds && place.side === "both";

const AT_EACH_WHEEL = new Set(["brakes", "tyres", "suspension", "bearings", "driveshaft"]);

function compareJobs(line: Job, fault: Job): Agreement {
  let best: Agreement = "different";
  for (const [area, { parts, isPlural }] of line.areas) {
    const recorded = fault.areas.get(area);
    if (!recorded) continue;
    const found = [compareParts(parts, recorded.parts)];
    const isOneOnly = [...parts, ...recorded.parts].some((part) => ONE_ONLY.has(part));
    if (!isOneOnly) {
      found.push(
        compareEnd(line, fault, AT_EACH_WHEEL.has(area)),
        compareSide(line, fault, ON_EACH_SIDE.has(area), isPlural),
      );
    }
    if (found.includes("different")) continue;
    if (!found.includes("unclear") && !isMixed(line) && !isMixed(fault)) return "same";
    best = "unclear";
  }
  return best;
}

export interface MotLine {
  text: string;
  /** "partly" means that the MOT recorded some of the jobs. "unread" names no part that we know. */
  kind: "matched" | "partly" | "unclear" | "none" | "unread";
  /** What the MOT recorded about this line. */
  faults: Fault[];
  /** What this line may also be about. */
  maybe: Fault[];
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

interface Recorded {
  fault: Fault;
  jobs: Job[];
}

function compareLine(text: string, recorded: readonly Recorded[]): MotLine {
  const jobs = readJobs(text);
  if (jobs.length === 0) return { text, kind: "unread", faults: [], maybe: [] };

  const same = new Set<Fault>();
  const unclear = new Set<Fault>();
  let isAllCovered = true;
  for (const job of jobs) {
    const ends = new Set<string>();
    let isDoubtful = false;
    for (const { fault, jobs: parts } of recorded) {
      for (const part of parts) {
        const agreement = compareJobs(job, part);
        if (agreement === "unclear") {
          unclear.add(fault);
          isDoubtful = true;
        }
        if (agreement !== "same") continue;
        same.add(fault);
        if (part.isBothEnds) ["front", "rear"].forEach((end) => ends.add(end));
        else ends.add(part.place.end ?? "");
      }
    }
    // "Front and rear discs" is covered only when both ends are recorded.
    const isCovered = job.isBothEnds ? ends.has("front") && ends.has("rear") : ends.size > 0;
    if (!isCovered && !isDoubtful) isAllCovered = false;
  }

  const maybe = [...unclear].filter((fault) => !same.has(fault));
  const kind =
    same.size > 0 ? (isAllCovered ? "matched" : "partly") : maybe.length > 0 ? "unclear" : "none";
  return { text, kind, faults: [...same], maybe };
}

export function compareWithMot(texts: readonly string[], faults: readonly Fault[]): MotLines {
  const recorded = faults.map((fault) => ({ fault, jobs: readJobs(fault.text) }));
  const lines = texts.map((text) => compareLine(text, recorded));
  const shown = new Set(lines.flatMap((line) => [...line.faults, ...line.maybe]));
  return { lines, notOnQuote: faults.filter((fault) => !shown.has(fault)) };
}
