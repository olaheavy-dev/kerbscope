import { type Place, placeOf } from "@/components/car3d/place";
import type { MotTestRecord } from "@/lib/vehicles/auditClient";
import { type Fault, failsBeforePass, latestFaults } from "@/lib/vehicles/faults";

import { FILLER, PARTS, SHORTHAND, TESTER_WORDS } from "./partNames";

// Compares the lines of a garage quote with the faults on the last MOT. It reads only the words, so
// the same quote always gives the same answer. A wrong answer could cost someone money, so:
// - "recorded" needs every word of the line and of the fault to be known, and the same part in the
//   same place
// - a word counts only for its own job: two jobs side by side never lend each other a place, "both", a
//   plural or a "not working"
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
  /** Each area named, with its parts, and which of them there are several of. No parts means that only
   * the area is named. */
  areas: Map<string, { parts: Set<string>; plurals: Set<string> }>;
  place: Place;
  /** True when the place comes from the job beside it: "front discs and pads". */
  isPlaceBorrowed: boolean;
  /** True when only the side comes from the next job: "front discs and pads nearside". */
  isSideBorrowed: boolean;
  /** True for "pads nearside", where the side can be for the whole list, but not "nearside pads". */
  isSideAfter: boolean;
  /** "Driver side" or "left": there is a side, but we cannot say which for every car. */
  isSideUnread: boolean;
  /** "Front spring (n/s), damper": the side is for the spring only. */
  isSideOwn: boolean;
  /** "Front discs/rear pads": which part each place is for, we cannot say. */
  isPlaceMixed: boolean;
  /** "Front and rear", or all four tyres. */
  isBothEnds: boolean;
  /** "Upper", "lower", "inner" and "outer" tell apart parts that share a name. */
  levels: string[];
  /** For a fault, its own words and those after it that name no other part. */
  wrong: string;
  /** "Not working", which a new bulb can put right. A loose or damaged lamp needs something else. */
  isLampOut: boolean;
  /** A lamp that points the wrong way. Only a job about the aim puts that right. */
  isAim: boolean;
  /** "Discs ok" is a note from the tester, not a fault. */
  isFine: boolean;
  /** Parts that a fault names but is not about: "caliper leaking brake fluid". */
  onlyMentioned: Set<string>;
  /** In "headlight - bulb", the headlight may be only where the work is. */
  isPartUnsure: boolean;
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

const PLACE =
  /\b(front|rear)\b|\b(near[\s-]?side|off[\s-]?side|[no]\/?s|left|right|driver'?s?|passenger'?s?)\b(?! (?:view|vision|air))/g;
const BETWEEN_PLACES = /^(?:[\s\-/,&+()]|\b(?:and|or|both|hand|sides?|axle|the)\b)*$/;

/** Places apart from each other, as in "front tyres: rear pads". "Front pads nearside" is one place. */
const isOther = (a: string, b: string) => Boolean(a && b && a !== b);

function countPlaces(text: string): "one" | "narrower" | "apart" {
  const hasPart = (piece: string) => PARTS.some(([, , words]) => piece.search(words) >= 0);
  const runs: { end: string; side: string; start: number; isJoined: boolean }[] = [];
  let last = -1;
  for (const { 0: found, 1: end = "", 2: side = "", index } of text.matchAll(PLACE)) {
    const run = runs.at(-1);
    if (run && BETWEEN_PLACES.test(text.slice(last, index))) {
      // "N/S/F N/S/R" is two places, and "nearside front" is one.
      run.isJoined ||= Boolean((run.end && end) || (run.side && side));
      run.end += end;
      run.side += side;
      run.isJoined ||= /[^\s]/.test(text.slice(last, index));
    } else runs.push({ end, side, start: index, isJoined: false });
    last = index + found.length;
    // "Tyres front/rear pads": each place is for the part on its own side.
    const isBetweenParts = runs.at(-1)!.isJoined && hasPart(text.slice(0, runs.at(-1)!.start));
    if (isBetweenParts && hasPart(text.slice(last))) return "apart";
  }
  const pairs = runs.flatMap((run, index) => runs.slice(0, index).map((other) => [run, other]));
  if (pairs.some(([a, b]) => isOther(a!.end, b!.end) || isOther(a!.side, b!.side))) return "apart";
  // "Front tyre N/S/F caliper": the same end, but only one of them has a side.
  const isNarrower = pairs.some(
    ([a, b]) =>
      (a!.end && b!.end && a!.side !== b!.side) || (a!.side && b!.side && a!.end !== b!.end),
  );
  return isNarrower ? "narrower" : "one";
}

function readJob(text: string): Job {
  // "Windscreen" already means the front one, and a rear view mirror is not at the rear.
  let rest = text.replace(/\bfront (?=wind)/g, "").replace(/\brear[\s-]?view\b/g, " ");
  if (/\bwipers?\b/.test(rest) && !/\brear\b/.test(rest)) rest = rest.replace(/\bfront\b/g, " ");
  // An aim is adjusted. An adjustment of anything else does not renew a part.
  if (/\baim\b/.test(rest)) rest = rest.replace(/\badj(?:ust\w*)?\b/g, " ");
  const withPlaces = rest;
  // "Caliper, 2 x labour" is one caliper.
  const isCounted =
    !/\blabour\b/.test(rest) &&
    /\b(?:pair|both|set of)\b|\bset\b(?=\W*$)|\bx\s?[2-4]\b|\b[2-4]\s?x\b/.test(rest);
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
      const known = areas.get(area) ?? { parts: new Set<string>(), plurals: new Set<string>() };
      if (part) known.parts.add(part);
      if (part && /[^s]s\)?$/.test(found)) known.plurals.add(part);
      areas.set(area, known);
      return " ";
    });
  }
  // "Brake pipe corroded" is about the pipe. A corroded mounting is about the body too.
  if (isCorroded && (areas.size === 0 || isStructure) && !areas.has("body")) {
    areas.set("body", { parts: new Set(), plurals: new Set() });
  }
  // "Exhaust rear silencer" is about the silencer.
  const exhaust = areas.get("exhaust")?.parts;
  if (exhaust && exhaust.size > 1) exhaust.delete("exhaust");
  // "Front discs (pair)". With two parts, the number may be for only one of them.
  const all = [...areas.values()].flatMap((area) =>
    [...area.parts].map((part) => ({ area, part })),
  );
  // "Both rear springs, NSR broken" is one part, but with two parts each place may be for another.
  const places = countPlaces(withPlaces);
  const isPlaceMixed = places === "apart" || (places === "narrower" && all.length > 1);
  const place = isPlaceMixed ? { end: null, side: null } : placeOf("", withPlaces);
  if (isCounted && all.length === 1) all[0]!.area.plurals.add(all[0]!.part);

  const isRenewed = /\b(?:new|replac\w*|renew\w*|fit\w*|suppl\w*)\b/.test(rest);
  const namesBothEnds =
    !isPlaceMixed && /\bfront\b/.test(text) && /\brear\b/.test(text) && place.end === null;
  const isAllTyres = isFour && place.end === null && place.side === null && areas.has("tyres");
  return {
    text,
    areas,
    place,
    isPlaceBorrowed: false,
    isSideBorrowed: false,
    isPlaceMixed,
    isSideOwn: false,
    wrong: text,
    isLampOut: false,
    isAim: false,
    isSideAfter: isSideAfterPart(text),
    isSideUnread:
      place.side === null &&
      /\b(?:left|right|pass(?:enger)?'?s?|driver'?s?)\b(?! (?:view|vision|air))/.test(rest),
    isBothEnds: namesBothEnds || isAllTyres,
    levels,
    isFine,
    onlyMentioned: new Set(),
    isPartUnsure: false,
    words: wordsIn(text),
    unknown: [
      // A repaired tyre, or one that moves to another wheel, is still a worn one.
      ...(areas.has("tyres")
        ? (rest.match(/\b(?:repair\w*|fix|punctures?|swap(?:s|ped|ping)?)\b/g) ?? [])
        : []),
      // A look at a part does not renew it.
      ...(isRenewed
        ? []
        : (rest.match(/\b(?:check|inspect|investigate|programming|topped)\b/g) ?? [])),
      // New fluid does not mend what holds it.
      ...(isRenewed || areas.get("brakes")?.parts.has("brake fluid")
        ? []
        : (rest.match(/\b(?:drain|refill|flush)\b/g) ?? [])),
      // A diagnosis is for a warning light.
      ...(isRenewed || areas.has("engine") || areas.has("abs")
        ? []
        : (rest.match(/\bdiagnos\w*/g) ?? [])),
      ...(
        rest
          .replace(PLACE_WORDS, " ")
          // Sizes and codes, such as "91v", "70ah" and "p21w".
          .replace(/\b(?!\d+\s?mm\b)[a-z]*\d[a-z\d]*/g, " ")
          .match(/[a-z][a-z']+(?![\d])/g) ?? []
      ).filter((word) => !FILLER.has(word)),
    ],
  };
}

const isSideNamed = ({ place, isSideUnread }: Job) => Boolean(place.side) || isSideUnread;

const hasNoPlace = ({ place, isBothEnds }: Job) => !place.end && !place.side && !isBothEnds;

const SEPARATOR = /([,;&+()]|\s[/-]\s|[.:]\s|\band\b|\bplus\b)/;
const IS_PLACE =
  /\b(?:front|rear|(?:near|off)[\s-]?side|[no]\/?s|left|right|both|pair|set)\b|\bx\s?\d|\d\s?x\b/;

/** "Discs and pads front": the place at the end can be for the parts before it too. */
function isPlaceAfterPart(text: string): boolean {
  const place = text.search(/\b(?:front|rear|(?:near|off)[\s-]?side)\b/);
  return place > 0 && PARTS.some(([, , words]) => text.slice(0, place).search(words) >= 0);
}

/**
 * Balancing and a valve come with a new tyre. Alone they are another job, so the tyre must stand right
 * beside them, and "new" or a size must belong to it.
 */
function writeOutFitting(text: string): string {
  return text.replace(
    /\b(valves?|fit\w*)\s*(?:&|\+|and|,|\/)\s*balanc\w*/g,
    (found, word: string, index: number) => {
      const before = text.slice(0, index).split(SEPARATOR);
      const own = before.at(-1)!;
      const isOwnEmpty =
        !IS_PLACE.test(own) && readJob(own).areas.size + readJob(own).unknown.length === 0;
      const beside = isOwnEmpty ? `${before.at(-3) ?? ""} ${own}` : own;
      const after = text.slice(index + found.length).split(SEPARATOR)[0]!;
      const isTyre = (piece: string) => {
        const { areas, isPlaceMixed } = readJob(piece);
        const isOnlyTyre = [...areas.keys()].every((area) => area === "tyres");
        return isOnlyTyre && !isPlaceMixed && (areas.size > 0 || TYRE_SIZE.test(piece));
      };
      // In "tyre, new valve", only the valve is new.
      const isNew = /\bnew\b.*\btyres?\b/.test(beside) || TYRE_SIZE.test(beside);
      const isFitted = word.startsWith("valve")
        ? isTyre(beside) && isNew && !IS_PLACE.test(after) && !readJob(after).areas.has("tyres")
        : isTyre(beside) || isTyre(after);
      return isFitted ? "fitted" : found;
    },
  );
}
const TYRE_SIZE = /\b\d{3}\/\d{2}/;

/** Rule numbers can stand in the middle: "Exhaust leaking (6.1.2 (a)) rear silencer holed". */
const RULE_NUMBER = /\(\d+(?:\.\d+)+[a-z]?(?:\s*\([a-z]+\))*\)/g;

const writeOut = (text: string) =>
  SHORTHAND.reduce(
    (written, [short, full]) => written.replace(short, full),
    writeOutFitting(
      text.toLowerCase().replace(/’/g, "'").replace(/[–—]/g, "-").replace(RULE_NUMBER, " ; "),
    ),
  );

/** "Both front springs and drop link" does not say that both links are done. */
const lentSide = ({ place, isSideOwn }: Job) =>
  isSideOwn || place.side === "both" ? null : place.side;

const isOnlyPlace = (piece: string) => {
  const { areas, unknown } = readJob(piece);
  return areas.size === 0 && unknown.length === 0 && IS_PLACE.test(piece);
};

const isNewTyre = ({ areas, text }: Job) =>
  areas.has("tyres") && (/\b(?:new|suppl\w+)\b/.test(text) || TYRE_SIZE.test(text));

/** Work on the part that is there already. In a list, only these words go back to the part before them. */
const IS_NOT_RENEWED =
  /^(?:repair\w*|puncture\w*|patch|plug|balanc\w*|pressures?|rotat\w*|swap\w*|strip|clean\w*|free|(?:re)?secure|adjust\w*|gaskets?|glass|aim|chip|brackets?|refurb\w*|reseal\w*|grease|drain|refill|flush|topped|programming|lubricat\w*)$/;
/** What was wrong with it, or a small word: "both rear springs - nearside broken". */
const IS_CONDITION =
  /^(?:incl?|inc|do|as|was|been|found|brok\w*|bulg\w*|lump|seized|inoperative|advis\w*|rott\w*|noisy|snapped|bald|low|blow\w*)$/;

/**
 * "N/S/F tyre - puncture repair" is one job, and so is "headlight: bulb". Without this, the first piece
 * would look like a new part.
 */
function keepWithPart(jobs: readonly Job[], joins: readonly string[]): Job[] {
  const kept: Job[] = [];
  let isAttached = false;
  jobs.forEach((job, index) => {
    const join = joins[index]!;
    const isClose = ["-", ":", "("].includes(join);
    const isAdded = ["and", "&", "+", "plus"].includes(join);
    const part = kept.at(-1);
    // Balancing and a valve come with a new tyre.
    const own =
      part && isNewTyre(part)
        ? job.unknown.filter((word) => !/^(?:valves?|balanc\w*)$/.test(word))
        : job.unknown;
    if (job.areas.size === 0 && part && (!isAdded || isAttached || own.length === 0)) {
      const words = own.filter((word) =>
        isClose ? !IS_CONDITION.test(word) && !WHAT_IS_WRONG.test(word) : IS_NOT_RENEWED.test(word),
      );
      isAttached = words.length > 0 || own.length === 0;
      if (isAttached) {
        kept[kept.length - 1] = { ...part, unknown: [...part.unknown, ...words] };
        return;
      }
    } else isAttached = false;
    if (part && job.areas.size > 0 && isClose && hasNoPlace(job) && !job.isSideUnread) {
      const partsOf = ({ areas }: Job) => [...areas.values()].flatMap((area) => [...area.parts]);
      // "Wheel cylinder leaking - new wheel cylinder" names one part twice.
      const isSamePart = partsOf(part).some((name) => partsOf(job).includes(name));
      kept[kept.length - 1] = isSamePart
        ? { ...part, onlyMentioned: new Set(partsOf(part)) }
        : { ...part, isPartUnsure: true };
    }
    kept.push(job);
  });
  return kept;
}

/** "Front discs and pads, nearside rear tyre" is three jobs, and the pads are at the front too. */
function readJobs(text: string, isQuote = false): Job[] {
  const pieces = writeOut(text)
    .replace(/\b([lr])\/?h\b/g, (_, side) => (side === "l" ? "left hand" : "right hand"))
    // "(N/S & O/S)" stays whole.
    .replace(/\(([^()]*)\)/g, (all, inside: string) =>
      isOnlyPlace(inside)
        ? `(${inside.replace(/[,;&+]|\band\b/g, "-").replace(/\s-\s/g, " -")})`
        : all,
    )
    .split(SEPARATOR);
  const jobs: Job[] = [];
  /** What stands before each job. */
  const joins: string[] = [];
  let waiting = "";
  let lastText = "";
  let isAfterLoosePlace = false;
  pieces.forEach((piece, index) => {
    const isRightAfterJob = jobs.length > 0 && waiting.trim() === (pieces[index - 1] ?? "").trim();
    waiting += piece;
    if (index % 2 === 1) return;
    const read = readJob(piece);
    if (isRightAfterJob && isOnlyPlace(piece)) {
      const before = pieces[index - 1]!;
      // "Coil spring (O/S/F), drop link": the brackets are about the part before them.
      if (before === "(") {
        lastText = `${lastText} ${piece}`;
        jobs[jobs.length - 1] = { ...readJob(lastText), isSideOwn: true };
        waiting = "";
        return;
      }
      // "Discs, nearside, caliper": it can be about either.
      const isJobAfter = pieces.slice(index + 1).some((other, i) => {
        return i % 2 === 1 && readJob(other).areas.size > 0;
      });
      if (isJobAfter && !/&|\+|and|plus/.test(before)) {
        jobs[jobs.length - 1] = { ...jobs.at(-1)!, isSideUnread: true };
        isAfterLoosePlace = true;
        waiting = "";
        return;
      }
    }
    // Places and small words, such as "nearside and", go with the next piece.
    const isAboutNext = read.unknown.every((word) =>
      /^(?:strip|free|remove|refit|check|inspect|investigate|drain|refill|flush|diagnos\w*)$/.test(
        word,
      ),
    );
    if (read.areas.size === 0 && isAboutNext) return;
    lastText = waiting;
    joins.push(waiting.trim().match(/^(?:and\b|plus\b|[^a-z\d])/)?.[0] ?? "");
    const job = readJob(waiting);
    jobs.push(isAfterLoosePlace ? { ...job, isSideUnread: true } : job);
    isAfterLoosePlace = false;
    waiting = "";
  });
  if (waiting.trim() && jobs.length > 0) jobs[jobs.length - 1] = readJob(lastText + waiting);

  const own = isQuote ? keepWithPart(jobs, joins) : jobs;
  const sided = own.map((job, index): Job => {
    if (job.place.end || job.isBothEnds) {
      // "Front discs, pads and calipers o/s": look past the parts that have no place.
      const next = own.slice(index + 1).find((other) => other.place.end || isSideNamed(other));
      if (isSideNamed(job) || !next || next.place.end || !next.isSideAfter) return job;
      // The side of another kind of part, such as a mirror, may not be for this one.
      if (![...job.areas.keys()].some((area) => next.areas.has(area))) {
        return { ...job, isSideUnread: true };
      }
      return {
        ...job,
        place: { ...job.place, side: lentSide(next) },
        isSideUnread: next.isSideUnread,
        isSideBorrowed: true,
      };
    }
    return job;
  });

  return sided.map((job, index) => {
    if (job.place.end || job.isBothEnds || job.isPlaceMixed) return job;
    const canLend = (other: Job | undefined) =>
      other && !hasNoPlace(other) && [...job.areas.keys()].some((area) => other.areas.has(area));
    const [before, after] = [sided[index - 1], sided[index + 1]];
    // In "calipers, rear pads", the place is for the pads.
    const isSamePart = [...job.areas].some(([area, { parts }]) =>
      [...parts].some((part) => after?.areas.get(area)?.parts.has(part)),
    );
    const isAfterLending = canLend(after) && (isSamePart || isPlaceAfterPart(after!.text));
    const beside = canLend(before) ? before : isAfterLending ? after : undefined;
    if (!beside) return job;
    // A side alone keeps its own side: "nearside front pads, offside discs".
    const side = job.place.side ?? lentSide(beside);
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
  if (line.isPlaceMixed || fault.isPlaceMixed) return "unclear";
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
  const [ourBeam, theirBeam] = [line, fault].map(
    ({ text }) => text.match(/\b(?:main|dipped)\b/)?.[0],
  );
  const isBeamSame = !ourBeam || !theirBeam || ourBeam === theirBeam;
  const isLevelSame =
    isBeamSame &&
    line.levels.length === fault.levels.length &&
    line.levels.every((level) => fault.levels.includes(level));
  // A word such as "shield" can make it another part.
  // The same word on both, such as "buckle" or "ratchet", is no doubt.
  const isFaultKnown = fault.unknown.every(
    (word) => TESTER_WORDS.has(word) || line.words.has(word),
  );
  const shared = [...ours.parts].filter((part) => theirs.parts.has(part));
  const isAboutPart = !shared.some(
    (part) => fault.onlyMentioned.has(part) || line.onlyMentioned.has(part),
  );
  // New fluid does not stop a leak.
  const isLeakDoubt = shared.includes("brake fluid") && /\bleak/.test(fault.text);
  // A "caliper bush" is not the caliper.
  const isJointDoubt = [...line.areas].some(
    ([other, { parts: names }]) =>
      other !== area && [...names].some((part) => BELONGS_TO_ANOTHER.has(part)),
  );
  const isOneOnly = shared.length > 0 && shared.every((part) => ONE_ONLY.has(part));
  // "Wishbone bushes" are the bushes of both wishbones, but "front brakes: new caliper" is one caliper.
  const main = shared.filter((part) => !BELONGS_TO_ANOTHER.has(part));
  const isSeveral =
    shared.length > 0 &&
    ((main.length > 0 ? main : shared).every((part) => ours.plurals.has(part)) ||
      (main.length === 1 && shared.some((p) => BELONGS_TO_ANOTHER.has(p) && ours.plurals.has(p))));
  // A few cars have track rods at the rear too.
  const isFrontOnly =
    shared.length > 0 &&
    shared.every((part) => FRONT_ONLY.has(part)) &&
    ![line, fault].some(({ place }) => place.end === "rear");
  const found = comparePlaces(
    isFrontOnly ? atFront(line) : line,
    isFrontOnly ? atFront(fault) : fault,
    area,
    isSeveral || parts.some((p) => ONE_AT_EACH_END.has(p)),
  );
  // One for the car needs no place, but two places that differ are still a doubt.
  const isOneSideNamed =
    shared.some((part) => SOMETIMES_TWO.has(part)) && !line.place.side !== !fault.place.side;
  const byPlace = !isOneOnly
    ? found
    : found === "different" ||
        isOneSideNamed ||
        line.isPlaceMixed ||
        fault.isPlaceMixed ||
        line.isSideUnread ||
        fault.isSideUnread ||
        compareSides(line, fault, true, false) === "different"
      ? "unclear"
      : "same";
  if (byPlace === "different") return "different";
  const isBulbDoubt =
    area === "lights" && /\bbulbs?\b/.test([...line.words].join(" ")) && !fault.isLampOut;
  const isAimDoubt = area === "lights" && fault.isAim && !line.words.has("aim");
  const isCertain =
    !isBulbDoubt &&
    !isAimDoubt &&
    !isLeakDoubt &&
    !line.isPartUnsure &&
    !isJointDoubt &&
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

/** Parts that a quote names but does not renew: "brake pipe to caliper", "blades for windscreen". */
function mentionedIn({ text, areas }: Job): Set<string> {
  const end = text.search(/\b(?:to|for|on|from|off|at|between)\b/);
  // "Brake hose - fit to caliper".
  if (/^[^a-z]*(?:fit )?(?:to|on|from|off|at|between)\b/.test(text)) {
    return new Set([...areas.values()].flatMap(({ parts }) => [...parts]));
  }
  const own = readJob(text.slice(0, Math.max(end, 0))).areas;
  if (![...own.values()].some(({ parts }) => parts.size > 0)) return new Set();
  return new Set(
    [...areas].flatMap(([area, { parts }]) =>
      [...parts].filter((part) => !own.get(area)?.parts.has(part)),
    ),
  );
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
  const jobs = readJobs(text, true).map((job) => ({
    ...job,
    onlyMentioned: new Set([...job.onlyMentioned, ...mentionedIn(job)]),
  }));
  const isNegative = NEGATIVE.test(text.toLowerCase());
  // A valve and balancing with no new tyre: the tyre beside them stays the old one.
  const isValveOnly = (index: number) => {
    const next = jobs[index + 1];
    const isValve = (job?: Job) => /\bvalves?\b/.test(job?.text ?? "");
    const isForNext = isValve(next) && !next!.areas.has("tyres") && !isNewTyre(jobs[index]!);
    return isValve(jobs[index]) || isForNext;
  };
  const same = new Set<Fault>();
  const maybe = new Set<Fault>();
  let isAllRecorded = jobs.length > 0;
  let isAllRead = jobs.length > 0;

  for (const [index, job] of jobs.entries()) {
    if (job.areas.size === 0 || !job.unknown.every((word) => IS_UPKEEP.test(word)))
      isAllRead = false;
    if (job.areas.size === 0) isAllRecorded = false;
    // Each part must be recorded in each place that the job names: "front and rear discs/pads" is
    // only partly about front discs and rear pads.
    const ends = job.isBothEnds ? ["front", "rear"] : ["any"];
    const sides = job.place.side === "both" ? ["nearside", "offside"] : ["any"];
    const wanted = new Set(
      [...job.areas].flatMap(([area, { parts }]) => {
        const own = [...parts].filter((part) => !job.onlyMentioned.has(part));
        if (parts.size > 0 && own.length === 0) return [];
        const main = mainParts(new Set(own));
        return (main.length > 0 ? main : parts.size > 0 ? [...parts] : [ANY_PART]).flatMap((part) =>
          ends.flatMap((end) => sides.map((side) => placeKey(area, part, end, side))),
        );
      }),
    );

    for (const { fault, jobs: faultJobs } of recorded) {
      for (const faultJob of faultJobs) {
        for (const area of job.areas.keys()) {
          const agreement = compareArea(area, job, faultJob);
          const isLineKnown = job.unknown.every(
            (word) =>
              faultJob.words.has(word) ||
              PUTS_RIGHT.some(([work, wrong]) => work.test(word) && wrong.test(faultJob.wrong)),
          );
          if (agreement === "different") continue;
          if (
            agreement === "unclear" ||
            isNegative ||
            (isValveOnly(index) && area === "tyres") ||
            !isLineKnown
          ) {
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

/** We know these words, but they do not renew a part. */
const IS_UPKEEP =
  /^(?:check|inspect|investigate|diagnos\w*|programming|topped|drain|refill|flush|swap\w*)$/;

/** Words that count only when the fault says the same: "secure battery" for an insecure one. */
const PUTS_RIGHT: [work: RegExp, wrong: RegExp][] = [
  [/^(?:re)?secure$/, /\b(?:insecure|loose|not secure\w*|detached)\b/i],
  [/^glass$/, /\bglass\b/i],
  [/^(?:free|strip)$/, /\b(?:seized|sticking|binding)\b/i],
];

/** After words like these, a part is what the fault touches: "caliper leaking brake fluid". */
const WHAT_IS_WRONG =
  /\b(?:leak\w*|does|not|has|have|is|are|foul\w*|contaminat\w*|worn|wear\w*|damag\w*|insecure|missing|corroded|near|close|at|inside|holed|bent|disconnect\w*|stretch\w*|against|below|above|behind|binding|twist\w*|chaf\w*|split|cover\w*|fractur\w*|detach\w*|deteriorat\w*|perish\w*|crack\w*|fray\w*|loose|excessiv\w*|serious\w*|slight\w*|touch\w*|rub\w*|contact\w*|caus\w*|allow\w*|affect\w*|obscur\w*|due|by|on|in|to|from|with)\b/;

/** Words that can stand before the part that they are about: "worn nearside front tyre". */
const WRONG_BEFORE_PART =
  /^(?:[^a-z]|\b(?:worn|corroded|damaged|cracked|leaking|loose|insecure|missing|split|holed|bent|fractured|deteriorated|perished|inoperative|excessively|seriously|slightly|badly|and|or|but|the|a|an|has|have|is|are)\b)+/;

/** The words that say which part a fault is about, before those that say what is wrong. */
function subjectOf(text: string): string {
  const rest = text.replace(WRONG_BEFORE_PART, "");
  const end = rest.search(WHAT_IS_WRONG);
  return end >= 0 ? rest.slice(0, end) : rest;
}

const LAMP_OUT =
  /\binoperative\b|\bnot (?:work|operat|function|illuminat|light)\w*|\b(?:lamps?|lights?|bulbs?|both|one|is|are) out\b(?! of)|\bblown\b/;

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

  const isOneJob = telling.length === 1;
  const whole = writeOut(fault.text);
  const jobs = (telling.length > 0 ? telling : all.slice(0, 1)).map((job) => {
    const subject = subjectOf(job.text);
    const { areas } = readJob(subject);
    const mentioned = [...job.areas].flatMap(([area, { parts }]) =>
      [...parts].filter((part) => !areas.get(area)?.parts.has(part)),
    );
    // With more than one part, only the words beside the lamp are about the lamp.
    const about = isOneJob ? whole : job.text;
    // "Mirror damaged, glass missing": the glass is the mirror's.
    const next = all.slice(all.indexOf(job) + 1);
    const other = next.findIndex(({ areas: named }) => named.size > 0);
    const tail = other >= 0 ? next.slice(0, other) : next;
    return {
      ...job,
      wrong: [job, ...tail].map(({ text }) => text).join(" "),
      isLampOut: LAMP_OUT.test(about),
      isAim: /\baim\w*/.test(about),
      // Its own words only: a "buckle" on the other side is not for this part.
      words: wordsIn(subject),
      onlyMentioned: new Set(mentioned),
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
