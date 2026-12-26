import { describe, expect, it } from "vitest";

import { answerTo, compareAll } from "./exam/score";

const kindOf = (line: string, ...defects: string[]) =>
  answerTo({ id: "", line, defects, expected: "", accept: [], why: "" });
const isClaim = (line: string, ...defects: string[]) =>
  ["matched", "partly"].includes(kindOf(line, ...defects));

/** The faults that each line claims, all read in one go: one pair at a time is too slow for CI. */
const claimsOf = (lines: readonly string[], faults: readonly string[]) =>
  new Map(
    compareAll([...new Set(lines)], faults).map((line) => [
      line.text,
      new Set(line.faults.map(({ text }) => text)),
    ]),
  );

// Two jobs written side by side. Joined in any way, they must not say that more was recorded than one
// of them says alone. Each job names its own place, so neither needs the other's.
const PLACES = ["N/S/F", "O/S/F", "N/S/R", "O/S/R", "Front", "Rear"];
const JOBS = ["tyre", "tyres", "brake pads", "brake caliper", "coil spring", "drop link"];
const SEPARATORS = [
  ", ",
  "; ",
  " & ",
  " and ",
  " + ",
  " / ",
  "/",
  " - ",
  ". ",
  ": ",
  " with ",
  " ",
];
const FAULTS = ["Nearside Front", "Offside Front", "Nearside Rear", "Offside Rear"].flatMap(
  (place) =>
    ["Tyre worn", "Brake pad(s) worn", "Brake caliper seized", "Coil spring fractured"]
      .concat("Anti-roll bar linkage ball joint worn")
      .map((what) => `${place} ${what}`),
);

describe("a word after a part that says what the job is", () => {
  const cut: [part: string, jobs: string[], fault: string][] = [
    [
      "N/S/F tyre",
      ["puncture repair", "balance", "check pressure", "rotate"],
      "Nearside Front Tyre worn close to legal limit",
    ],
    ["N/S/F caliper", ["strip and clean"], "Nearside Front Brake caliper leaking"],
    ["Exhaust", ["resecure", "new gasket"], "Exhaust has a major leak"],
    ["Handbrake", ["adjust"], "Parking brake efficiency below requirements"],
    ["Rear shoes", ["adjust"], "Rear Brake shoes wearing thin, both"],
    ["N/S headlight", ["aim"], "Nearside Headlamp not working"],
    ["N/S mirror", ["glass"], "Nearside Mirror insecure"],
    ["Windscreen", ["chip repair"], "Windscreen damaged"],
    ["N/S/F brake pipe", ["bracket"], "Nearside Front Brake pipe corroded"],
  ];
  it.each([" - ", " – ", ": ", ", ", " (", ". "])("still counts after %j", (separator) => {
    const wrong = cut.flatMap(([part, words, fault]) =>
      words
        .map((word) => part + separator + word + (separator === " (" ? ")" : ""))
        .filter((line) => isClaim(line, fault)),
    );
    expect(wrong).toEqual([]);
  });
});

describe("a place or a number between two jobs", () => {
  const loose = ["pair", "x2", "both sides", "n/s", "nearside and offside"];
  it.each(loose)("%s, is lent to neither", (word) => {
    const wrong: string[] = [];
    for (const before of [", ", "; ", " / ", " ("]) {
      const joins = before === " (" ? ["), ", ") and ", ") "] : [", ", " & ", " and ", " + ", "; "];
      for (const after of joins) {
        const line = `Front discs${before}${word}${after}front brake caliper`;
        if (isClaim(line, "Nearside Front Brake caliper leaking")) wrong.push(line);
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe("two jobs side by side", () => {
  const jobs = PLACES.flatMap((place) => JOBS.map((job) => [`${place} ${job}`, `${job} ${place}`]));

  it.each(SEPARATORS)("joined by %j on a quote, claim no more than each alone", (separator) => {
    const pairs = jobs.flatMap(([before, after]) =>
      jobs.flatMap(([otherBefore, otherAfter]) => [
        [before!, otherBefore!],
        [after!, otherAfter!],
        // "Tyre front/rear pads": two places touch, and each is for its own part.
        [after!, otherBefore!],
      ]),
    );
    const alone = claimsOf(jobs.flat(), FAULTS);
    const joined = claimsOf(
      pairs.map((pair) => pair.join(separator)),
      FAULTS,
    );
    const wrong = pairs.flatMap(([x, y]) =>
      [...joined.get(x! + separator + y!)!]
        .filter((fault) => !alone.get(x!)!.has(fault) && !alone.get(y!)!.has(fault))
        .map((fault) => `${x}${separator}${y} | ${fault}`),
    );
    expect(wrong).toEqual([]);
    // Without this, a test that reads nothing would pass too.
    expect(alone.get("N/S/F tyre")).toContain("Nearside Front Tyre worn");
  });

  it.each(SEPARATORS)(
    "joined by %j in one MOT item, claim no more than each alone",
    (separator) => {
      const lines = PLACES.flatMap((place) => JOBS.map((job) => `${place} ${job}`));
      const pairs = FAULTS.flatMap((x) => FAULTS.map((y) => [x, y] as const));
      const alone = claimsOf(lines, FAULTS);
      const joined = claimsOf(
        lines,
        pairs.map((pair) => pair.join(separator)),
      );
      const wrong = lines.flatMap((line) =>
        pairs
          .filter(([x, y]) => joined.get(line)!.has(x + separator + y))
          .filter(([x, y]) => !alone.get(line)!.has(x) && !alone.get(line)!.has(y))
          .map(([x, y]) => `${line} | ${x}${separator}${y}`),
      );
      expect(wrong).toEqual([]);
    },
  );
});

it.each([
  // Two places in one job
  ["Front discs/rear pads", "Front Brake pad(s) wearing thin, both"],
  ["Front tyres: rear pads", "Rear Tyre worn"],
  ["Swap front tyres to rear", "Rear Tyre worn, both"],
  ["Rear tyres", "Front tyres worn. Rear brake pads low"],
  ["Rear pads", "Front brake pads worn but rear brake discs pitted"],
  ["O/S/F tyre", "Nearside Front Tyre worn 3mm offside 5mm"],
  [
    "Front track rod end o/s",
    "Nearside Track rod end ball joint worn - offside suspension arm bush worn",
  ],
  ["Tyres front/rear pads", "Rear Tyre worn"],
  ["Track rod end N/S - O/S drop link", "Offside Track rod end ball joint worn"],
  ["Rear tyres", "Tyres worn front - rear brake pads low"],
  ["O/S/F tyre", "Tyre worn nearside front - offside front brake hose corroded"],
  ["N.S. front tyre - O.S. front drop link", "Offside Front Tyre worn"],
  ["Tyre O/S/R & F/pads", "Offside Front Tyre worn"],
  // One place and two parts that have nothing to do with each other
  ["N/S/F tyre. Wheel bearing", "Nearside Front Wheel bearing noisy"],
  ["O/S/F tyre - headlight bulb", "Offside Headlamp not working"],
  ["Rear shoes - tyres", "Rear Tyre worn, both"],
  ["N/S tyre - back box", "Nearside Rear Tyre worn"],
  ["Front tyre (n/s & o/s), front wheel bearing", "Offside Front Wheel bearing noisy"],
  // A place or a number in brackets is for the part before it
  ["Coil spring (O/S/F), drop link (N/S/F)", "Offside Front Anti-roll bar linkage ball joint worn"],
  ["Wheel bearing (O/S/F), CV boot (N/S/F)", "Offside Front Constant velocity joint gaiter split"],
  ["Tyre (N/S/F), brake hose (O/S/F)", "Nearside Front Brake hose deteriorated"],
  ["Headlight bulb (N/S), wing mirror (O/S)", "Nearside Mirror insecure"],
  ["Front spring (n/s), shock absorber", "Nearside Front Shock absorber leaking"],
  ["Front discs (pair), caliper", "Nearside Front Brake caliper leaking brake fluid"],
  ["Wiper blades (pair), front tyre", "Nearside Front Tyre worn"],
  ["Front tyres (x2), front wheel bearing", "Nearside Front Wheel bearing noisy"],
  ["Front discs, both sides, front caliper", "Nearside Front Brake caliper leaking"],
  // "New", a valve and balancing
  ["New wiper blades, N/S/F tyre valve & balance", "Nearside Front Tyre worn"],
  ["New battery and N/S/F tyre valve & balance", "Nearside Front Tyre worn"],
  ["Full service, new air filter, n/s/r tyre valve & balance", "Nearside Rear Tyre worn"],
  ["New tyre, n/s/f wheel valve and balance", "Nearside Front Wheel damaged"],
  ["New N/S/F tyre, N/S/R fit & balance", "Nearside Rear Tyre worn"],
  ["N/S/F tyre, new valve & balance", "Nearside Front Tyre worn"],
  ["N/S/F tyre new valve & balance", "Nearside Front Tyre worn"],
  ["N/S/F tyre - new valve and balancing", "Nearside Front Tyre worn"],
  // "Aim" and "adjust"
  ["Handbrake adjust / headlamp aim", "Handbrake efficiency below requirements"],
  ["Headlamp aim / handbrake adjust", "Handbrake efficiency below requirements"],
  ["Mirror adjust n/s / headlamp aim", "Nearside Mirror insecure"],
  // "Both" and plurals
  ["Both front springs and drop link", "Nearside Front Anti-roll bar linkage ball joint worn"],
  ["Both front pads and caliper", "Nearside Front Brake caliper leaking"],
  ["Front brakes - new caliper", "Nearside Front Brake caliper leaking brake fluid"],
  ["Rear brakes - wheel cylinder", "Nearside Rear Wheel cylinder leaking"],
  ["Lights - brake light bulb", "Nearside Stop lamp not working"],
  ["Front pads/caliper", "Nearside Front Brake caliper leaking"],
  ["Front tyre inc set tracking", "Nearside Front Tyre worn"],
  ["Set up front brake caliper", "Nearside Front Brake caliper seized"],
  ["Door mirror glass", "Nearside Mirror glass cracked"],
  ["Front ball joint", "Offside Front Ball joint excessively worn"],
  ["Front suspension bush", "Nearside Front Suspension bush worn"],
  ["Rear bush", "Offside Rear Suspension bush perished"],
  ["Front caliper 2 x labour", "Nearside Front Brake caliper leaking"],
  // A part that the quote only mentions
  ["Brake pipe n/s/r to caliper", "Nearside Rear Brake caliper leaking"],
  ["Fit new tyre to n/s/f wheel", "Nearside Front Wheel damaged"],
  ["N/S/F wheel off to fit caliper", "Nearside Front Wheel damaged"],
  ["Wiper blades for windscreen", "Windscreen damaged"],
  ["Track rod end n/s to steering rack", "Steering rack leaking"],
  ["N/S/F brake hose off caliper", "Nearside Front Brake caliper leaking"],
  ["N/S/F brake pipe at caliper", "Nearside Front Brake caliper leaking"],
  ["N/S/F brake hose - fit to caliper", "Nearside Front Brake caliper leaking"],
  // The smaller part after the bigger one
  ["N/S headlight - bulb", "Nearside Headlamp insecure"],
  ["Seat belt n/s/f - buckle", "Nearside Front Seat belt webbing frayed"],
  ["N/S/F shock absorber - top mount", "Nearside Front Shock absorber leaking"],
  ["N/S/F suspension arm - bush", "Nearside Front Suspension arm ball joint worn"],
  ["Bonnet - struts", "Bonnet insecure"],
  ["Number plate - bulb", "Registration plate deteriorated"],
  ["New rear tyres, valves & balance front tyres", "Front Tyre worn, both"],
  ["New O/S/R tyre, new valve & balance N/S/F tyre", "Nearside Front Tyre worn"],
  // Work that renews nothing
  ["Swap front tyres side to side", "Nearside Front Tyre worn"],
  ["Tyres swapped front to rear", "Front Tyre worn, both"],
  ["Fix n/s/f tyre", "Nearside Front Tyre worn"],
  ["Check n/s/f caliper", "Nearside Front Brake caliper leaking"],
  ["Inspect front brake discs", "Front Brake disc worn, both"],
  ["Investigate exhaust", "Exhaust has a major leak"],
  ["Exhaust diagnostic", "Exhaust has a major leak"],
  ["Radiator flush", "Radiator leaking"],
  ["Drain and refill radiator", "Radiator leaking"],
  ["Radiator - drain and refill", "Radiator leaking"],
  ["Radiator topped up", "Radiator leaking"],
  ["ABS module programming", "ABS module faulty"],
  // Another lamp, or a lamp that works
  ["Headlight bulb n/s", "Nearside Headlamp aim too low, offside not working"],
  ["Headlight bulbs", "Both headlamps are out of adjustment"],
  ["N/S dipped beam bulb", "Nearside Headlamp main beam not working"],
  ["New n/s headlight", "Nearside Headlamp aim too low"],
  ["Headlight washer n/s", "Nearside Headlamp not working"],
  // A part that the fault only mentions
  ["N/S/R disc", "Nearside Front Brake disc worn, Nearside Rear Brake pipe corroded near disc"],
  ["N/S/F tyre", "Worn nearside front suspension arm in contact with tyre"],
  ["N/S/F caliper", "Corroded nearside front brake pipe near caliper"],
  // A place that belongs to the next part
  ["Brake pipes, front pads", "Nearside Front Brake pipe corroded"],
  ["Calipers, rear pads", "Rear Brake caliper seized"],
  // Another part, or a job that does not put the fault right
  ["Exhaust mid pipe", "Exhaust back box leaking"],
  ["Exhaust back box", "Exhaust mid pipe holed"],
  ["N/S mirror glass", "Nearside Mirror insecure"],
  ["N/S/F tyre repair", "Nearside Front Tyre worn close to legal limit"],
  ["Secure exhaust", "Exhaust has a major leak"],
  ["R&R n/s/f caliper", "Nearside Front Brake caliper leaking"],
  ["Free off n/s/f caliper", "Nearside Front Brake caliper leaking"],
  ["Handbrake shoes", "Parking brake efficiency below minimum requirement"],
  ["N/S/F caliper pins", "Nearside Front Brake caliper leaking brake fluid"],
  ["Battery light", "Battery insecure"],
  ["Brake fluid change", "Offside Rear Brake fluid leaking from wheel cylinder"],
  ["Secure n/s/f caliper", "Nearside Front Brake caliper leaking, brake hose insecure"],
  ["Resecure exhaust", "Exhaust leaking, undertray insecure"],
  ["N/S mirror glass", "Nearside Mirror insecure, headlamp glass cracked"],
  ["Strip n/s/f caliper", "Nearside Front Brake caliper leaking"],
  ["N/S/F caliper", "Nearside Front Brake pipe below caliper corroded"],
  ["N/S/F disc", "Nearside Front Brake pads binding disc"],
  ["N/S/F caliper bush", "Nearside Front Brake caliper leaking brake fluid"],
])("claims nothing for %s: %s", (line, fault) => expect(isClaim(line, fault)).toBe(false));

it.each([
  ["O/S/F tyre 205/55R16, valve & balance", "Offside Front Tyre worn", "matched"],
  ["Rear shocks (pair)", "Nearside Rear Shock absorber leaking", "matched"],
  ["Drop link (N/S/F)", "Nearside Front Anti-roll bar linkage ball joint worn", "matched"],
  ["Coil spring (O/S/F), drop link (N/S/F)", "Offside Front Coil spring fractured", "partly"],
  ["Front discs and pads", "Nearside Front Brake disc worn", "partly"],
  ["Discs and pads front", "Nearside Front Brake disc worn", "partly"],
  ["Exhaust back box", "Exhaust back box leaking", "matched"],
  ["N/S/F & R tyres", "Nearside Front Tyre worn", "partly"],
  ["Headlight bulb n/s", "Nearside Headlamp not working", "matched"],
  ["Adjust n/s headlamp aim", "Nearside Headlamp aim too low", "matched"],
  ["N/S headlight bulb", "Nearside Headlamp not working on dipped beam", "matched"],
  ["N/S main beam bulb", "Nearside Headlamp not working on main beam", "matched"],
  ["Brake fluid change", "Brake fluid contaminated", "matched"],
  ["Secure exhaust", "Exhaust insecure", "matched"],
  ["Brake pipe n/s/r to caliper", "Nearside Rear Brake pipe corroded", "matched"],
  ["N/S/F wheel off to fit caliper", "Nearside Front Brake caliper leaking", "matched"],
  ["Bulb for n/s headlight", "Nearside Headlamp not working", "matched"],
  ["New N/S/F tyre, valve & balance", "Nearside Front Tyre worn", "matched"],
  ["N/S/F tyre supplied and fitted, valve & balance", "Nearside Front Tyre worn", "matched"],
  ["Front brake pads and sundry widgets", "Front Brake pad(s) wearing thin, both", "partly"],
  ["Check and replace n/s/f caliper", "Nearside Front Brake caliper leaking", "matched"],
  ["Swap front brake pads (pair)", "Front Brake pad(s) wearing thin, both", "matched"],
  ["Drain and replace radiator", "Radiator leaking", "matched"],
  ["Brake fluid drain and refill", "Brake fluid contaminated", "matched"],
  // Both jobs stay on the line, so one of them is only a part of it
  ["Front discs - new pads", "Front Brake pad(s) worn, both", "partly"],
  ["Front discs/pads - new pads", "Front Brake pad(s) worn, both", "partly"],
  ["Front discs/pads: new pads", "Front Brake pad(s) worn, both", "partly"],
  ["Rear pads worn - new rear pads", "Rear Brake pad(s) worn, both", "matched"],
  ["Front discs: new pads", "Front Brake pad(s) worn, both", "partly"],
  ["Tyres, front and rear", "Rear Tyre worn, both", "partly"],
])("still links %s: %s", (line, fault, kind) => expect(kindOf(line, fault)).toBe(kind));
