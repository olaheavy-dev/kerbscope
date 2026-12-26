import { describe, expect, it } from "vitest";

import { answerTo } from "./exam/score";

const kindOf = (line: string, ...defects: string[]) =>
  answerTo({ id: "", line, defects, expected: "", accept: [], why: "" });
const isClaim = (line: string, ...defects: string[]) =>
  ["matched", "partly"].includes(kindOf(line, ...defects));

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

describe("two jobs side by side", () => {
  const jobs = PLACES.flatMap((place) => JOBS.map((job) => [`${place} ${job}`, `${job} ${place}`]));

  it.each(SEPARATORS)("joined by %j on a quote, claim no more than each alone", (separator) => {
    const wrong: string[] = [];
    const alone = new Map(
      jobs.flat().flatMap((job) => FAULTS.map((fault) => [job + fault, isClaim(job, fault)])),
    );
    jobs.forEach(([before, after], index) => {
      // Every seventh partner is enough to meet each other job and each other place.
      for (let other = index % 7; other < jobs.length; other += 7) {
        const [otherBefore, otherAfter] = jobs[other]!;
        for (const [x, y] of [
          [before!, otherBefore!],
          [after!, otherAfter!],
        ] as const) {
          for (const fault of FAULTS) {
            if (alone.get(x + fault) || alone.get(y + fault)) continue;
            if (isClaim(x + separator + y, fault)) wrong.push(`${x}${separator}${y} | ${fault}`);
          }
        }
      }
    });
    expect(wrong).toEqual([]);
  });

  it.each(SEPARATORS)(
    "joined by %j in one MOT item, claim no more than each alone",
    (separator) => {
      const lines = ["N/S/F", "O/S/R"].flatMap((place) =>
        ["tyre", "brake pads", "brake caliper", "coil spring", "drop link"].map(
          (job) => `${place} ${job}`,
        ),
      );
      const wrong: string[] = [];
      for (const x of FAULTS) {
        for (const y of FAULTS) {
          for (const line of lines) {
            if (isClaim(line, x) || isClaim(line, y)) continue;
            if (isClaim(line, x + separator + y)) wrong.push(`${line} | ${x}${separator}${y}`);
          }
        }
      }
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
])("still links %s: %s", (line, fault, kind) => expect(kindOf(line, fault)).toBe(kind));
