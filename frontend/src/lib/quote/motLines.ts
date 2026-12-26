import { type Place, placeOf } from "@/components/car3d/place";
import type { MotTestRecord } from "@/lib/vehicles/auditClient";
import { type Fault, failsBeforePass, latestFaults } from "@/lib/vehicles/faults";

import { FILLER, PARTS, SHORTHAND, TESTER_WORDS, writeOutValves } from "./partNames";

// Compares the lines of a garage quote with the faults on the last MOT. It reads only the words, so
// the same quote always gives the same answer. A wrong answer could cost someone money, so:
// - "recorded" needs every word of the line and of the fault to be known, and the same part in the
//   same place
// - "no match" says only that we found none, and the page then lists every other fault
// - anything else is "unclear", or is not compared.

/** A car has one of these on each side, so silence about the side is a doubt. */
const ON_EACH_SIDE = new Set(
  "brakes tyres wheels suspension bearings driveshaft lights mirrors seat-belts body door".split(
    " ",
  ),
);
const AT_EACH_WHEEL = new Set("brakes tyres wheels suspension bearings driveshaft".split(" "));
/** One for the whole car, although the others in its area are at each wheel. */
const ONE_ONLY = new Set([
  "abs",
  "handbrake",
  "handbrake cable",
  "brake fluid",
  "steering rack",
  "plate light",
]);
/** One on most cars and two on some, so a side in only one of the texts is a doubt. */
const SOMETIMES_TWO = new Set(["handbrake cable", "plate light"]);
const ONE_AT_EACH_END = new Set(["subframe"]);
/** A car has these at the front only, so a line or a fault need not say so. */
const FRONT_ONLY = new Set(["headlight", "track rod", "steering rack gaiter"]);
/** A joint or a bush belongs to another part, so alone it does not say which. */
const BELONGS_TO_ANOTHER = new Set(["ball joint", "bush", "pin"]);

const CORROSION = /\bcorro\w+|\brust\w*|\bholed\b/;
const STRUCTURE =
  /\bprescribed area\b|\bmounting\b|\banchorage\b|\bstructur\w*|\bchassis\b|\bfloor\b/;
/** "Discs ok" and "not included" turn the meaning round. */
const NEGATIVE = /\b(?:ok|okay|not?|none|without|excl\w*|except\w*|unless|if)\b/;
const PLACE_WORDS =
  /\b(?:near|off)[\s-]?side\b|\b[no]\/?s(?:\/?[fr])?\b|\b[no]\/side\b|\b(?:front|rear|left|right|hand|sides?|driver'?s?|passenger'?s?|both|all|pair|set)\b/g;

/** One job on a line, or one part of a fault. */
interface Job {
  text: string;
  /** Each area named, with its parts. No parts means that only the area is named. */
  areas: Map<string, { parts: Set<string>; isPlural: boolean }>;
  place: Place;
  /** True when the place comes from the job beside it: "front discs and pads". */
  isPlaceBorrowed: boolean;
  /** True when only the side comes from the next job: "front discs and pads nearside". */
  isSideBorrowed: boolean;
  /** True for "pads nearside", where the side can be for the whole list, but not "nearside pads". */
  isSideAfter: boolean;
  /** "Driver side" or "left": there is a side, but we cannot say which for every car. */
  isSideUnread: boolean;
  /** "Front and rear", or all four tyres. */
  isBothEnds: boolean;
  /** "Upper", "lower", "inner" and "outer" tell apart parts that share a name. */
  levels: string[];
  /** "Not working", which a new bulb can put right. A loose or damaged lamp needs something else. */
  isLampOut: boolean;
  /** "Discs ok" is a note from the tester, not a fault. */
  isFine: boolean;
  /** Parts that a fault names but is not about: "caliper leaking brake fluid". */
  onlyMentioned: Set<string>;
  unknown: string[];
  /** The words that say which part it is. For a fault, those before what is wrong with it. */
  words: Set<string>;
}

const wordsIn = (text: string) => new Set(text.match(/[a-z][a-z']+/g) ?? []);

const SIDE_WORDS =
  /\b(?:near|off)[\s-]?side\b|\b[no]\/?s\b|\b(?:left|right|both|driver'?s?|pass(?:enger)?'?s?)\b/;

function isSideAfterPart(text: string): boolean {
  const side = text.search(SIDE_WORDS);
  return side > 0 && PARTS.some(([, , words]) => text.slice(0, side).search(words) >= 0);
}

function readJob(text: string): Job {
  // "Windscreen" already means the front one, and a rear view mirror is not at the rear.
  let rest = text.replace(/\bfront (?=wind)/g, "").replace(/\brear[\s-]?view\b/g, " ");
  if (/\bwipers?\b/.test(rest) && !/\brear\b/.test(rest)) rest = rest.replace(/\bfront\b/g, " ");
  const place = placeOf("", rest);
  const isCounted = /\b(?:pair|set|both)\b|\bx\s?[2-4]\b|\b[2-4]\s?x\b/.test(rest);
  // The 4 in "2 x Ventus Prime 4" is a name.
  const isFour =
    !/\b[1-3]\s?x\b|\bx\s?[1-3]\b/.test(rest) &&
    /\b(?:4|four)\s?(?:x|new|tyres?|off)\b|\bx\s?4\b|\ball (?:4|four)\b/.test(rest);
  const isCorroded = CORROSION.test(rest);
  const isStructure = STRUCTURE.test(rest);
  const levels: string[] = rest.match(/\b(?:upper|lower|inner|outer|trailing)\b/g) ?? [];
  const isFine = /\b(?:ok|okay|fine|good|satisfactory|not worn)\b/.test(rest);

  const areas: Job["areas"] = new Map();
  for (const [area, part, words] of PARTS) {
    // Tester's prose mentions oil and the engine beside other parts.
    if (area === "engine" && areas.size > 0) continue;
    rest = rest.replace(words, (found) => {
      const known = areas.get(area) ?? { parts: new Set<string>(), isPlural: isCounted };
      if (part) known.parts.add(part);
      if (/s\)?$/.test(found)) known.isPlural = true;
      areas.set(area, known);
      return " ";
    });
  }
  // "Brake pipe corroded" is about the pipe. A corroded mounting is about the body too.
  if (isCorroded && (areas.size === 0 || isStructure) && !areas.has("body")) {
    areas.set("body", { parts: new Set(), isPlural: false });
  }

  const namesBothEnds = /\bfront\b/.test(text) && /\brear\b/.test(text) && place.end === null;
  const isAllTyres = isFour && place.end === null && place.side === null && areas.has("tyres");
  return {
    text,
    areas,
    place,
    isPlaceBorrowed: false,
    isSideBorrowed: false,
    isLampOut: false,
    isSideAfter: isSideAfterPart(text),
    isSideUnread:
      place.side === null &&
      /\b(?:left|right|pass(?:enger)?'?s?|driver'?s?)\b(?! (?:view|vision|air))/.test(rest),
    isBothEnds: namesBothEnds || isAllTyres,
    levels,
    isFine,
    onlyMentioned: new Set(),
    words: wordsIn(text),
    unknown: (
      rest
        .replace(PLACE_WORDS, " ")
        // Sizes and codes, such as "91v", "70ah" and "p21w".
        .replace(/\b(?!\d+\s?mm\b)[a-z]*\d[a-z\d]*/g, " ")
        .match(/[a-z][a-z']+(?![\d])/g) ?? []
    ).filter((word) => !FILLER.has(word)),
  };
}

const isSideNamed = ({ place, isSideUnread }: Job) => Boolean(place.side) || isSideUnread;

const hasNoPlace = ({ place, isBothEnds }: Job) => !place.end && !place.side && !isBothEnds;

/** Rule numbers can stand in the middle: "Exhaust leaking (6.1.2 (a)) rear silencer holed". */
const RULE_NUMBER = /\(\d+(?:\.\d+)+[a-z]?(?:\s*\([a-z]+\))*\)/g;

const writeOut = (text: string) =>
  SHORTHAND.reduce(
    (written, [short, full]) => written.replace(short, full),
    writeOutValves(text.toLowerCase().replace(/’/g, "'").replace(RULE_NUMBER, " ")),
  );

/** "Front discs and pads, nearside rear tyre" is three jobs, and the pads are at the front too. */
function readJobs(text: string): Job[] {
  const pieces = writeOut(text)
    .replace(/\b([lr])\/?h\b/g, (_, side) => (side === "l" ? "left hand" : "right hand"))
    .split(/([,;&+()]|\s\/\s|\band\b|\bplus\b)/);
  const jobs: Job[] = [];
  let waiting = "";
  let lastText = "";
  pieces.forEach((piece, index) => {
    waiting += piece;
    if (index % 2 === 1) return;
    const read = readJob(piece);
    // Places and small words, such as "nearside and", go with the next piece.
    if (read.areas.size === 0 && read.unknown.length === 0) return;
    lastText = waiting;
    jobs.push(readJob(waiting));
    waiting = "";
  });
  if (waiting.trim() && jobs.length > 0) jobs[jobs.length - 1] = readJob(lastText + waiting);

  const sided = jobs.map((job, index): Job => {
    if (job.place.end || job.isBothEnds) {
      // "Front discs, pads and calipers o/s": look past the parts that have no place.
      const next = jobs.slice(index + 1).find((other) => other.place.end || isSideNamed(other));
      if (isSideNamed(job) || !next || next.place.end || !next.isSideAfter) return job;
      // The side of another kind of part, such as a mirror, may not be for this one.
      if (![...job.areas.keys()].some((area) => next.areas.has(area))) {
        return { ...job, isSideUnread: true };
      }
      return {
        ...job,
        place: { ...job.place, side: next.place.side },
        isSideUnread: next.isSideUnread,
        isSideBorrowed: true,
      };
    }
    return job;
  });

  return sided.map((job, index) => {
    if (job.place.end || job.isBothEnds) return job;
    const beside = [sided[index - 1], sided[index + 1]].find(
      (other) =>
        other && !hasNoPlace(other) && [...job.areas.keys()].some((area) => other.areas.has(area)),
    );
    if (!beside) return job;
    // A side alone keeps its own side: "nearside front pads, offside discs".
    const side = job.place.side ?? beside.place.side;
    return {
      ...job,
      place: { end: beside.place.end, side },
      isBothEnds: beside.isBothEnds,
      isSideUnread: job.isSideUnread || (!side && beside.isSideUnread),
      isPlaceBorrowed: true,
    };
  });
}

type Agreement = "same" | "unclear" | "different";

const mainParts = (parts: Set<string>) =>
  [...parts].filter((part) => !BELONGS_TO_ANOTHER.has(part));

function compareParts(area: string, line: Set<string>, fault: Set<string>): Agreement {
  if (line.size === 0 || fault.size === 0) return "unclear";
  if (mainParts(line).some((part) => fault.has(part))) {
    // "Suspension arm bush" is not the ball joint on that arm.
    const isJointNamed = [...line].every(
      (part) => !BELONGS_TO_ANOTHER.has(part) || fault.has(part),
    );
    return isJointNamed ? "same" : "unclear";
  }
  if (line.size === 1 && fault.size === 1 && fault.has([...line][0]!)) return "same";
  // A cable of the handbrake, a strut of the bonnet: near, but not the same part.
  const isRelated = [...line].some((ours) =>
    [...fault].some((theirs) => ours.startsWith(theirs) || theirs.startsWith(ours)),
  );
  if (isRelated) return "unclear";
  // These parts join each other, and garages and testers name them in different ways.
  return ["suspension", "exhaust", "abs"].includes(area) ? "unclear" : "different";
}

function compareEnds(line: Job, fault: Job, isAtWheel: boolean): Agreement {
  if (line.isBothEnds || fault.isBothEnds) {
    return line.isBothEnds && !fault.isBothEnds && !fault.place.end ? "unclear" : "same";
  }
  if (line.place.end && fault.place.end) {
    return line.place.end === fault.place.end ? "same" : "different";
  }
  return line.place.end || fault.place.end || isAtWheel ? "unclear" : "same";
}

function compareSides(line: Job, fault: Job, isSided: boolean, isPlural: boolean): Agreement {
  const ours = line.place.side;
  const theirs = fault.place.side;
  if (line.isSideUnread || fault.isSideUnread) return "unclear";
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

function comparePlaces(line: Job, fault: Job, area: string, isPlural: boolean): Agreement {
  const isSided = ON_EACH_SIDE.has(area);
  const byEnd = compareEnds(line, fault, AT_EACH_WHEEL.has(area));
  const bySide = compareSides(line, fault, isSided, isPlural);
  const isPlaceBorrowed = line.isPlaceBorrowed || fault.isPlaceBorrowed;
  if (byEnd === "different" && !isPlaceBorrowed) return "different";
  if (bySide === "different" && !isPlaceBorrowed) {
    return line.isSideBorrowed || fault.isSideBorrowed ? "unclear" : "different";
  }
  return byEnd !== "same" || bySide !== "same" || isMixed(line) || isMixed(fault)
    ? "unclear"
    : "same";
}

const atFront = (job: Job): Job =>
  job.place.end || job.isBothEnds ? job : { ...job, place: { ...job.place, end: "front" } };

/** How one area of a job compares with a fault. */
function compareArea(area: string, line: Job, fault: Job): Agreement {
  const ours = line.areas.get(area)!;
  const theirs = fault.areas.get(area);
  if (!theirs) return "different";
  const parts = [...ours.parts, ...theirs.parts];
  const byPart = compareParts(area, ours.parts, theirs.parts);
  if (byPart === "different") return "different";
  // "Upper arm" and "arm" may be two parts, so both must say the same.
  const isLevelSame =
    line.levels.length === fault.levels.length &&
    line.levels.every((level) => fault.levels.includes(level));
  // A word such as "shield" can make it another part.
  // The same word on both, such as "buckle" or "ratchet", is no doubt.
  const isFaultKnown = fault.unknown.every(
    (word) => TESTER_WORDS.has(word) || line.words.has(word),
  );
  const shared = [...ours.parts].filter((part) => theirs.parts.has(part));
  const isAboutPart = !shared.some((part) => fault.onlyMentioned.has(part));
  const isOneOnly = shared.length > 0 && shared.every((part) => ONE_ONLY.has(part));
  // A few cars have track rods at the rear too.
  const isFrontOnly =
    shared.length > 0 &&
    shared.every((part) => FRONT_ONLY.has(part)) &&
    ![line, fault].some(({ place }) => place.end === "rear");
  const found = comparePlaces(
    isFrontOnly ? atFront(line) : line,
    isFrontOnly ? atFront(fault) : fault,
    area,
    ours.isPlural || parts.some((p) => ONE_AT_EACH_END.has(p)),
  );
  // One for the car needs no place, but two places that differ are still a doubt.
  const isOneSideNamed =
    shared.some((part) => SOMETIMES_TWO.has(part)) && !line.place.side !== !fault.place.side;
  const byPlace = !isOneOnly
    ? found
    : found === "different" ||
        isOneSideNamed ||
        line.isSideUnread ||
        fault.isSideUnread ||
        compareSides(line, fault, true, false) === "different"
      ? "unclear"
      : "same";
  if (byPlace === "different") return "different";
  const isBulbDoubt =
    area === "lights" && /\bbulbs?\b/.test([...line.words].join(" ")) && !fault.isLampOut;
  const isCertain =
    !isBulbDoubt &&
    byPart === "same" &&
    byPlace === "same" &&
    isLevelSame &&
    isFaultKnown &&
    isAboutPart &&
    !fault.isFine;
  return isCertain ? "same" : "unclear";
}

export interface MotLine {
  text: string;
  /**
   * "partly" means that the MOT recorded some of the line. "unread" means that we do not know enough
   * of the words to say that nothing was recorded.
   */
  kind: "matched" | "partly" | "unclear" | "none" | "unread";
  /** What the MOT recorded about this line. */
  faults: Fault[];
  /** What this line may also be about. */
  maybe: Fault[];
}

export interface MotLines {
  lines: MotLine[];
  /** Recorded, but we linked no line of the quote to it. */
  notLinked: Fault[];
}

/** The last MOT's faults. When the car failed before that pass, also what the failed tests listed. */
export function lastMotFaults(history: readonly MotTestRecord[]): Fault[] {
  const latest = history.at(-1);
  const fails = failsBeforePass(history);
  if (!latest || !fails) return latestFaults(history);
  // Read each failed day as if it were the latest test, so that every fault keeps its own date.
  const fromFails = [...fails.dates].reverse().flatMap((day) =>
    latestFaults([
      ...history.filter(({ completedDate }) => completedDate < day),
      {
        ...latest,
        testNumber: `failed-${day}`,
        completedDate: day,
        defects: fails.items.filter(({ completedDate }) => completedDate === day),
      },
    ]),
  );
  return [...latestFaults(history), ...fromFails].map((fault, index) => ({
    ...fault,
    number: index + 1,
  }));
}

interface Recorded {
  fault: Fault;
  jobs: Job[];
}

/** Stands for a job that names only an area, which no fault can fully cover. */
const ANY_PART = "any part";
const placeKey = (area: string, part: string, end: string, side: string) =>
  [area, part, end, side].join("|");

const isPlaceWrong = (line: Job, fault: Job) =>
  !line.isPlaceBorrowed &&
  !line.isSideBorrowed &&
  ((line.place.end && fault.place.end && line.place.end !== fault.place.end) ||
    (line.place.side &&
      fault.place.side &&
      compareSides(line, fault, true, false) === "different"));

function compareLine(text: string, recorded: readonly Recorded[]): MotLine {
  const jobs = readJobs(text);
  const isNegative = NEGATIVE.test(text.toLowerCase());
  const same = new Set<Fault>();
  const maybe = new Set<Fault>();
  let isAllRecorded = jobs.length > 0;
  let isAllRead = jobs.length > 0;

  for (const job of jobs) {
    if (job.areas.size === 0 || job.unknown.length > 0) isAllRead = false;
    if (job.areas.size === 0) isAllRecorded = false;
    // Each part must be recorded in each place that the job names: "front and rear discs/pads" is
    // only partly about front discs and rear pads.
    const ends = job.isBothEnds ? ["front", "rear"] : ["any"];
    const sides = job.place.side === "both" ? ["nearside", "offside"] : ["any"];
    const wanted = new Set(
      [...job.areas].flatMap(([area, { parts }]) => {
        const main = mainParts(parts);
        return (main.length > 0 ? main : parts.size > 0 ? [...parts] : [ANY_PART]).flatMap((part) =>
          ends.flatMap((end) => sides.map((side) => placeKey(area, part, end, side))),
        );
      }),
    );

    for (const { fault, jobs: faultJobs } of recorded) {
      for (const faultJob of faultJobs) {
        for (const area of job.areas.keys()) {
          const agreement = compareArea(area, job, faultJob);
          const isLineKnown = job.unknown.every((word) => faultJob.words.has(word));
          if (agreement === "different") continue;
          if (agreement === "unclear" || isNegative || !isLineKnown) {
            maybe.add(fault);
            continue;
          }
          same.add(fault);
          for (const part of faultJob.areas.get(area)!.parts) {
            if (faultJob.onlyMentioned.has(part)) continue;
            for (const end of faultJob.isBothEnds ? ["front", "rear"] : [faultJob.place.end]) {
              const { side } = faultJob.place;
              for (const one of side === "both" ? ["nearside", "offside"] : [side]) {
                [end ?? "any", "any"].forEach((e) =>
                  [one ?? "any", "any"].forEach((o) => wanted.delete(placeKey(area, part, e, o))),
                );
              }
            }
          }
        }
        // The same unknown word on both, such as "bracket", or a fault whose part we do not know.
        const isSameWord = job.unknown.some((word) => faultJob.unknown.includes(word));
        const isFaultUnread = faultJob.areas.size === 0;
        if (isSameWord || (isFaultUnread && !isPlaceWrong(job, faultJob))) maybe.add(fault);
      }
    }
    if (wanted.size > 0) isAllRecorded = false;
  }

  same.forEach((fault) => maybe.delete(fault));
  const kind =
    same.size > 0
      ? isAllRecorded
        ? "matched"
        : "partly"
      : maybe.size > 0
        ? "unclear"
        : isAllRead
          ? "none"
          : "unread";
  return { text, kind, faults: [...same], maybe: [...maybe] };
}

/** After words like these, a part is what the fault touches: "caliper leaking brake fluid". */
const WHAT_IS_WRONG =
  /\b(?:leak\w*|does|not|has|have|is|are|foul\w*|contaminat\w*|worn|wear\w*|damag\w*|insecure|missing|corroded|near|close|at|inside|holed|bent|disconnect\w*|stretch\w*|against|twist\w*|chaf\w*|split|cover\w*|fractur\w*|detach\w*|deteriorat\w*|perish\w*|crack\w*|fray\w*|loose|excessiv\w*|serious\w*|slight\w*|touch\w*|rub\w*|contact\w*|caus\w*|allow\w*|affect\w*|obscur\w*|due|by|on|in|to|from|with)\b/;

const LAMP_OUT =
  /\binoperative\b|\bnot (?:work|operat|function|illuminat|light)\w*|\b(?:lamps?|lights?|bulbs?|both|one|is|are) out\b|\bblown\b/;

function readFault(fault: Fault): Recorded {
  const pieces = readJobs(fault.text);
  // "Discs worn, pitted or scored, but not weakened both sides": the last words are about the discs.
  const isOnlyBoth = ({ areas, place, isBothEnds }: Job) =>
    areas.size === 0 && place.side === "both" && !place.end && !isBothEnds;
  // They say nothing about a part that is named earlier.
  const all: Job[] = [];
  for (const job of pieces) {
    const index = all.findLastIndex(({ areas }) => areas.size > 0);
    const last = all[index];
    if (!isOnlyBoth(job)) all.push(job);
    else if (last) {
      all[index] = { ...last, place: { ...last.place, side: last.place.side ?? "both" } };
    }
  }
  // Most pieces that name no part are the tester's prose, but one with a place may be another fault.
  const telling = all.filter((job) => job.areas.size > 0 || !hasNoPlace(job));
  // An unknown word in any piece can change the part, as in "brake disc (shield insecure)".
  const strange = all.filter(({ areas }) => areas.size === 0).flatMap(({ unknown }) => unknown);

  const lower = writeOut(fault.text);
  const start = lower.search(WHAT_IS_WRONG);
  const subjectWords = wordsIn(start > 0 ? lower.slice(0, start) : lower);
  const subject = readJobs(start > 0 ? lower.slice(0, start) : "");
  const isSubject = (area: string, part: string) =>
    subject.some(({ areas }) => areas.get(area)?.parts.has(part));
  const isOneJob = telling.filter(({ areas }) => areas.size > 0).length === 1;
  const jobs = (telling.length > 0 ? telling : all.slice(0, 1)).map((job) => {
    const named = [...job.areas].flatMap(([area, { parts }]) =>
      [...parts].map((part) => [area, part] as const),
    );
    const mentioned = subject.length > 0 ? named.filter((name) => !isSubject(...name)) : [];
    return {
      ...job,
      // With more than one part, only the words beside the lamp are about the lamp.
      isLampOut: LAMP_OUT.test(isOneJob ? lower : job.text),
      // Its own words only: a "buckle" on the other side is not for this part.
      words: new Set([...job.words].filter((word) => subjectWords.has(word))),
      onlyMentioned: new Set(mentioned.map(([, part]) => part)),
      unknown: [...job.unknown, ...strange],
    };
  });
  return { fault, jobs };
}

export function compareWithMot(texts: readonly string[], faults: readonly Fault[]): MotLines {
  const recorded = faults.map(readFault);
  const lines = texts.map((text) => compareLine(text, recorded));
  const linked = new Set(lines.flatMap((line) => [...line.faults, ...line.maybe]));
  return { lines, notLinked: faults.filter((fault) => !linked.has(fault)) };
}
