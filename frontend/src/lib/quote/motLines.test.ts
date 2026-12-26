import { describe, expect, it } from "vitest";

import type { MotTestRecord } from "@/lib/vehicles/auditClient";
import { latestFaults } from "@/lib/vehicles/faults";

import { compareWithMot, lastMotFaults } from "./motLines";

const test = (over: Partial<MotTestRecord> = {}): MotTestRecord =>
  ({
    testNumber: "1",
    completedDate: "2026-03-14",
    result: "PASSED",
    odometerMiles: 1,
    defects: [],
    ...over,
  }) as MotTestRecord;
const defect = (text: string, zone = "general", severity = "ADVISORY") =>
  ({ text, zone, severity }) as MotTestRecord["defects"][number];
const kindOf = (line: string, fault: string, zone?: string) =>
  compareWithMot([line], latestFaults([test({ defects: [defect(fault, zone)] })])).lines[0]!.kind;

const DISCS = "Nearside and offside front brake disc worn, pitted or scored";
const ARM = "Nearside front suspension arm pin or bush worn";
const TYRE = "Offside rear tyre worn close to legal limit (5.2.3 (e))";

describe("one line against one fault", () => {
  it.each([
    ["Front brake discs", DISCS],
    ["Supply and fit 2 x Michelin front tyres", "Nearside front tyre worn"],
    ["Discs and pads front", "Front brake disc and pads worn, both"],
    ["LH front tyre", "Nearside front tyre worn"],
    ["Exhaust", "Exhaust has a minor leak of exhaust gases"],
    ["Wiper blades", "Front windscreen wiper does not clear the windscreen"],
    ["Front subframe", "Front sub-frame corroded but not seriously weakened"],
    ["Nearside front tyre", "Nearside front tread depth 2mm"],
    ["Nearside front wheel bearing", "Nearside front hub bearing noisy"],
    ["Airbag light", "SRS malfunction indicator lamp indicates a system malfunction"],
    ["ABS light", "Anti-lock braking system MIL indicates a system malfunction"],
    ["Engine management light diagnostic", "Engine MIL inoperative or indicates a malfunction"],
    ["ABS light diagnostic", "ABS warning lamp indicates a fault"],
    ["Front tyres", "Front tyre worn"],
    ["Nearside front wishbone", "Nearside front suspension arm ball joint worn"],
    ["Windscreen wiper blades", "Windscreen wiper blade defective"],
    ["Replace N/S/F suspension arm", ARM],
    ["N/S/F lower suspension arm", "Nearside front lower suspension arm ball joint worn"],
    ["Front wishbones x2", ARM],
    ["Rear tyres", TYRE],
    ["Offside rear tyre", TYRE],
    ["Offside front strut", "Offside front shock absorber leaking"],
    ["New windscreen", "Windscreen damaged but not adversely affecting vision"],
    ["Brake light bulb, nearside", "Nearside stop lamp not working"],
    // Garage shorthand, sizes, brands, and rule numbers in the middle of the record.
    ["O/S/F ARB drop link", "Offside Front Anti-roll bar linkage ball joint worn (5.3.4 (a) (i))"],
    ["Pads, F/pads 2 x Mintex S&F", "Front Brake pad(s) wearing thin (1.1.13 (a) (ii))"],
    ["n/s/f lwr ball jt", "Nearside Front Lower Suspension arm ball joint worn (5.3.4 (a) (i))"],
    ["O/S/R tyre 225/45 R17 91V", "Offside Rear Tyre has ply or cords exposed (5.2.3 (d) (ii))"],
    ["Exhaust rear silencer", "Exhaust has a major leak (6.1.2 (a)) rear silencer holed"],
    ["N/S/F and N/S/R tyres", "Nearside front and nearside rear tyres worn"],
    // These are only at the front, so the record or the line need not say so.
    ["O/S track rod end", "Offside Front Track rod end ball joint worn (2.1.3 (b) (i))"],
    // The same rare word on both.
    ["Nearside front seat belt buckle", "Nearside Front Seat belt buckle not functioning"],
  ])("%s is recorded: %s", (line, fault) => expect(kindOf(line, fault)).toBe("matched"));

  it.each([
    // The end or the side is missing on one of them.
    ["Brake discs", DISCS],
    ["Rear tyre", TYRE],
    ["Tyres", TYRE],
    ["Front brake discs", "Brake disc worn"],
    ["Offside front suspension arm", "Front suspension arm worn"],
    ["Front tyre", "Front tyre worn"],
    ["Rear windscreen replacement", "Windscreen damaged"],
    ["Rear wiper blade", "Windscreen wiper blade defective"],
    // The tyre has no place of its own, and a wheel is not a tyre.
    ["Nearside front wheel and tyre", "Nearside front tyre worn"],
    ["Front tyre and wiper blades", "Nearside front tyre worn"],
    ["Driver side front tyre", "Offside front tyre worn"],
    // A word that we do not know, or one that turns the meaning round.
    ["Nearside front Zyx tyre", "Nearside front tyre worn"],
    ["Front brake pads (discs ok)", "Front brake discs worn, both"],
    ["Front left tyre, rear tyre", "Nearside rear tyre worn"],
    ["Front bracket", "Nearside front bracket insecure"],
    ["New battery", "Nearside front widget insecure"],
    // The place comes from the job beside it.
    ["Front suspension arm and coil springs", "Nearside rear coil spring fractured or broken"],
    ["Front discs and pads, brake pipes", "Rear brake pipe corroded"],
    ["Offside headlight bulb and brake light bulb", "Nearside stop lamp not working"],
    ["Offside front outer CV boot", "Offside front inner constant velocity joint gaiter split"],
    ["Front brake discs", "Front pads low, discs ok"],
    ["Rear tyres", "Front tyres worn, rear tyres ok"],
    ["Rear brake pads", "Front tyres worn, rear 3mm"],
    ["Nearside front wheel bearing", "Front pads 3mm, NSF bearing noisy"],
    // An emissions reading does not say which part.
    ["New exhaust", "Exhaust carbon monoxide content after 2nd fast idle exceeds default limits"],
    ["Catalytic converter", "Exhaust carbon monoxide content at idle excessive"],
    ["Lambda sensor", "Exhaust lambda reading outside specified limits"],
    ["DPF", "Exhaust emits an excessive level of metered smoke"],
    ["Welding", "Nearside rear suspension mounting holed"],
    // The same part, but another joint, another level, or something fixed to it.
    ["Nearside front suspension arm bush", "Nearside front suspension arm ball joint worn"],
    ["Nearside front outer CV boot", "Nearside front constant velocity joint gaiter split"],
    ["Replace N/S/F lower suspension arm", ARM],
    ["Front brake discs", "Nearside front brake disc shield insecure"],
    ["Nearside front tyre", "Nearside front tyre valve damaged"],
    ["Front brake pads", "Front brake pad retaining clip missing, both"],
    ["Nearside front ball joint", "Nearside front ball joint dust cover damaged"],
    ["Nearside front suspension arm bush", "Nearside front suspension arm pin worn"],
    ["Front brake discs", "Nearside front brake disc (shield insecure)"],
    ["Windscreen replacement", "Front windscreen wiper does not clear the windscreen"],
    ["Brake fluid change", "Nearside front brake caliper leaking brake fluid"],
    ["Nearside front tyre", "Nearside front spring fouling the tyre"],
    ["Windscreen", "Windscreen sticker in the swept area"],
    // Parts that join each other.
    ["Nearside front upper arm", "Nearside front lower suspension arm pin or bush worn"],
    ["Nearside front drop link", "Nearside front anti-roll bar bush worn"],
    // Some joint or bush, but not which.
    ["Nearside front lower ball joint", "Nearside front track rod end ball joint worn"],
    ["Front suspension arm bushes", "Front anti-roll bar bush worn"],
    ["Nearside front wishbone", "Nearside front lower ball joint worn"],
    // Corrosion near another part.
    [
      "Welding nearside rear",
      "Nearside rear suspension component mounting prescribed area excessively corroded",
    ],
    ["Weld offside sill", "Offside seat belt anchorage prescribed area corroded"],
    // Two corners in one text.
    ["Offside front tyre", "Tyres worn, nearside front and offside rear"],
    // Only the area is named.
    ["Front brake repair", DISCS],
    ["Front brake pads", "Offside front brake lining worn"],
    ["Front brake pads", "Front brakes imbalanced"],
    ["Welding", "Offside sill corroded"],
    // A possible cause, which the record does not name.
    ["Handbrake cable", "Parking brake efficiency below minimum requirement"],
    ["Rocker cover gasket", "Oil leak, but not excessive"],
    ["Alternator", "Battery charging warning lamp illuminated"],
    ["4 wheel laser alignment", "Nearside Front Tyre worn on inner edge"],
    // The whole lamp, when the record is about its aim.
    ["Headlight unit n/s", "Nearside Headlamp aim too low (4.1.2 (a))"],
  ])("%s is unclear: %s", (line, fault) => expect(kindOf(line, fault)).toBe("unclear"));

  it.each([
    ["Rear brake discs", DISCS],
    ["Front brake pads", DISCS],
    ["Nearside rear tyre", TYRE],
    ["Offside front suspension arm", ARM],
    ["Wiper arm", ARM],
    ["Brake light bulb", DISCS],
    ["Welding", "Nearside front brake pipe corroded"],
    ["Number plate", "Registration plate lamp not working"],
    ["Front brake discs and rear brake pads", "Nearside rear brake disc worn"],
    ["Nearside front tyre, offside rear tyre", "Offside front tyre worn"],
    ["Rear view mirror and front tyres", "Offside rear tyre worn"],
    ["Windscreen wiper blades", "Windscreen has damage to an area in the swept zone"],
    ["Replace windscreen", "Windscreen washer provides insufficient washer liquid"],
    ["Front brake pads x4", "Rear brake pad(s) wearing thin"],
    ["Front brake pads and wear indicators", "Nearside front direction indicator not working"],
    ["Indicator bulb", "Engine malfunction indicator lamp illuminated"],
    ["Battery", "Tyre worn"],
    ["All four tyres", "Spare tyre defective"],
    ["Brake pipe", "Nearside front brake hose damaged"],
    ["Rear brake caliper", "Nearside front brake caliper leaking brake fluid"],
    ["Offside front brake hose", "Nearside front brake hose leaking brake fluid"],
    ["Door mirrors", "Interior rear view mirror insecure"],
    ["Rear tailgate struts", "Nearside rear shock absorber leaking"],
    ["Front bonnet struts", "Front shock absorbers leaking"],
    ["Oil change", "Nearside front shock absorber has a light misting of oil"],
    ["Rear tyres", "Nearside front widget insecure"],
    ["Pollen filter", "Diesel particulate filter has been tampered with"],
    ["Key fob battery", "Battery insecure"],
    ["Oil and filter service 5w30", DISCS],
    ["Door lock actuator o/s/r", "Offside Rear Brake actuator corroded"],
  ])("%s has no match: %s", (line, fault) => expect(kindOf(line, fault)).toBe("none"));

  it.each(["", "Labour", "MOT", "Car wash", "Parts and fitting", "Misc", "Front grommet"])(
    "cannot read “%s”",
    (line) => expect(kindOf(line, DISCS)).toBe("unread"),
  );
});

// Found by attacking the word lists. These must never say that the MOT recorded the line.
it.each([
  ["N/S handbrake cable", "Offside Rear Parking brake cable frayed (1.1.11)"],
  ["O/S/R handbrake cable", "Nearside Rear Parking brake cable corroded"],
  ["N/S number plate bulb", "Offside Registration plate lamp not working"],
  ["Front discs driver side", "Nearside Front Brake disc worn"],
  ["Front pads passenger side", "Offside Front Brake pad(s) wearing thin"],
  ["Rear springs passenger side", "Offside Rear Coil spring fractured"],
  ["Front tyres left", "Offside Front Tyre worn"],
  ["Front shocks (left)", "Offside Front Shock absorber leaking"],
  ["Exhaust heat shield", "Exhaust leaking near heat shield"],
  ["N/S/F brake pipe bracket", "Nearside Front Brake pipe corroded near bracket"],
  ["N/S/F brake hose bracket", "Nearside Front Brake hose chafed on bracket"],
  ["N/S/F tyre", "Nearside Front Brake hose twisted near tyre"],
  ["N/S/F brake disc", "Nearside Front Driveshaft gaiter split covered brake disc"],
  ["Brake light bulbs x2", "High level stop lamp inoperative"],
  ["Wheel trim n/s/f", "Nearside Front Wheel damaged"],
  ["Wheel balance n/s/f", "Nearside Front Wheel distorted"],
  ["Tyre balance n/s/f", "Nearside Front Tyre worn"],
  ["N/S mirror trim", "Nearside Mirror insecure"],
  ["Seat belt trim n/s/f", "Nearside Front Seat belt webbing frayed"],
  ["Bonnet paint", "Bonnet insecure"],
  ["Bonnet respray", "Bonnet insecure"],
  ["N/S/F disc clean", "Nearside Front Brake disc worn"],
  ["Airbag light reset", "Airbag missing"],
  ["2 x Hankook Ventus Prime 4 tyres", "Nearside front tyre worn"],
  ["Bonnet struts", "Bonnet insecure"],
  ["Boot struts", "Tailgate insecure"],
  ["Wiper arm", "Windscreen wiper blade deteriorated"],
  ["O/S/R trailing arm", "Offside Rear Track control arm bush worn"],
  ["Headlight bulbs", "Main beam warning lamp inoperative"],
  ["Front subframe bush", "Front Subframe corroded"],
  ["N/S/F shock", "Nearside Front Strut top mount worn"],
  ["N/S/F shock absorber", "Nearside Front Shock absorber top mount worn"],
  ["Thermostat", "Radiator leaking"],
  ["Coolant flush", "Radiator leaking"],
  ["Carbon clean", "Fuel injector leaking"],
  ["Wheel valve & balance n/s/f", "Nearside Front Wheel damaged"],
  ["Front discs and pads nearside", "Offside Front Brake disc worn"],
  ["Front discs & pads O/S", "Nearside Front Brake disc worn"],
  ["Front discs and pads driver side", "Nearside Front Brake disc worn"],
  ["Rear springs and shocks o/s", "Nearside Rear Coil spring fractured"],
  ["Front tyres and discs o/s", "Nearside Front Tyre worn"],
  ["Pair of Ventus Prime 4 tyres", "Nearside front tyre worn"],
  ["O/S/F caliper", "Offside Front Brake pipe holed at caliper"],
  ["N/S/R wheel cylinder", "Nearside Rear Brake pipe holed at wheel cylinder"],
  ["N/S/F tyre", "Nearside Front Wheel bent inside tyre"],
  ["F/R/H discs", "Nearside Front Brake disc worn"],
  ["N/S handbrake cable", "Parking brake cable frayed"],
  ["N/S/F headlight bulb", "Nearside Front Headlamp lens cloudy"],
  ["N/S/F headlight bulb", "Nearside Front Headlamp circuit short"],
  ["N/S/F headlight bulb", "Nearside Front Headlamp insecure"],
  ["N/S/F headlight bulb", "Nearside Front Headlamp aim too high"],
  ["Headlight adjustment", "Nearside Front Headlamp not working"],
  ["Handbrake adjust", "Rear Brake shoes wearing thin"],
  ["Handbrake adjustment", "Parking brake lever insecure"],
  ["Offside headlight bulb", "Offside headlamp aim too low"],
  ["Handbrake adjustment", "Parking brake efficiency only just meets requirements"],
  ["N/S/F headlight bulb", "Nearside Front Headlamp reflector lens damaged"],
  ["N/S mirror indicator", "Nearside Mirror glass cracked"],
  ["N/S/F tyre valve & balance", "Nearside Front Tyre worn"],
  ["Handbrake cable", "Driver side parking brake cable frayed"],
  [
    "Nearside front seat belt buckle",
    "Nearside front seat belt and offside front seat belt buckle damaged",
  ],
  ["N/S/F tyre", "Front tyre worn, nearside sill corroded"],
  ["O/S/F tyre", "Front tyre worn, offside sill corroded"],
  ["N/S/F brake disc", "Front brake disc worn and nearside headlamp aim too low"],
  ["Front tyre and n/s wing mirror", "Nearside Front Tyre worn"],
  ["Front tyre and wing mirror n/s", "Nearside Front Tyre worn"],
  ["Front tyre, o/s headlight bulb", "Offside Front Tyre worn"],
  ["Front coil spring, n/s sill weld", "Nearside Front Coil spring fractured"],
  ["Front discs, pads and calipers o/s", "Nearside Front Brake disc worn"],
  ["Front discs, pads and calipers o/s", "Nearside Front Brake pad(s) wearing thin"],
  ["Front shocks, springs and top mounts n/s", "Offside Front Shock absorber leaking"],
  ["Handbrake cable and shoes n/s", "Offside Rear Parking brake cable frayed"],
])("does not claim that %s is recorded: %s", (line, fault) =>
  expect(["unclear", "none", "unread"]).toContain(kindOf(line, fault)),
);

// A word about one job says nothing about the job beside it.
it.each([
  [
    "N/S/F headlight bulb",
    "Nearside Front Headlamp colour incorrect, Offside Front Headlamp not working",
  ],
  ["N/S headlight bulb", "Nearside Headlamp lens damaged, washer not working"],
  [
    "N/S/F tyre",
    "Front tyre worn, rear brake discs worn, pitted or scored, but not weakened both sides",
  ],
  ["Handbrake adjust, headlamp aim", "Handbrake efficiency below requirements"],
  ["New O/S/R tyre and N/S/F tyre valve & balance", "Nearside Front Tyre worn"],
  ["New O/S/R tyre, N/S/F valve & balance", "Nearside Front Tyre worn"],
])("does not carry a word over to another job: %s", (line, fault) =>
  expect(kindOf(line, fault)).not.toMatch(/matched|partly/),
);

it("does not take one handbrake cable for two that the line names", () => {
  const line = "Front handbrake cable/rear handbrake cable";
  expect(kindOf(line, "Rear Parking brake cable frayed")).toBe("unclear");
  expect(kindOf("Handbrake cable", "Parking brake cable frayed")).toBe("matched");
});

it("keeps a word for the job that it belongs to", () => {
  const lamps = "Nearside Front Headlamp colour incorrect, Offside Front Headlamp not working";
  expect(kindOf("O/S/F headlight bulb", lamps)).toBe("matched");
  expect(kindOf("New N/S/F tyre, valve & balance", "Nearside Front Tyre worn")).toBe("matched");
  const tyres = "Nearside Front Tyre worn and Offside Rear Tyre worn";
  expect(kindOf("New O/S/R tyre and N/S/F tyre valve & balance", tyres)).toBe("partly");
});

it("still matches when the side at the end is the recorded one", () => {
  expect(kindOf("Front disc and pad nearside", "Nearside Front Brake disc worn")).toBe("partly");
  expect(kindOf("Front discs and pads nearside", "Nearside Rear Brake disc worn")).toBe("none");
});

// The MOT did record these, or may have, so "No match found" would be wrong.
it.each([
  ["N/S/R wheel slave cylinder", "Nearside Rear Wheel cylinder leaking"],
  ["Rear n/s slave cylinder", "Nearside Rear Brake cylinder leaking"],
  ["N/S/F alloy", "Nearside Front Wheel rim damaged"],
  ["Alloy repair o/s/r", "Offside Rear Road wheel cracked"],
  ["N/S/F door lock", "Nearside Front Door does not latch securely"],
  ["O/S/F door lock actuator", "Offside Front Door will not open from inside"],
  ["Oil filter", "Oil leak from filter"],
  ["Radiator", "Engine leaking coolant"],
  ["Water pump", "Engine leaking coolant"],
  ["Fuel filter", "Fuel leak"],
  ["O/S track rod end", "Offside Rear Track rod end ball joint worn"],
  ["F/R/pads", "Front Brake pad(s) wearing thin"],
  ["N/S/F/R tyres", "Nearside Rear Tyre worn"],
  ["OSF/R shocks", "Offside Rear Shock absorber leaking"],
  ["NSR/F tyres", "Nearside Front Tyre worn"],
  ["Brake light bulb", "High level stop lamp not working"],
  ["High level brake light", "Stop lamp not working"],
  ["ABS sensor o/s/f", "Electronic stability control warning lamp indicates a system malfunction"],
])("does not say no match for %s: %s", (line, fault) =>
  expect(kindOf(line, fault)).not.toBe("none"),
);

it("lists what is recorded but is not linked to a line", () => {
  const faults = latestFaults([test({ defects: [defect(DISCS), defect(ARM), defect(TYRE)] })]);
  const { lines, notLinked } = compareWithMot(["Front discs", "Rear tyre"], faults);
  expect(lines.map(({ kind }) => kind)).toEqual(["matched", "unclear"]);
  expect(notLinked.map(({ number }) => number)).toEqual([2]);
});

it("keeps what a failed test found when the car passed a retest that day", () => {
  const history = [
    test({ result: "FAILED", defects: [defect(TYRE, "rear_right_tyre", "MAJOR")] }),
    test({ testNumber: "2" }),
  ];
  expect(lastMotFaults(history).map(({ text }) => text)).toEqual([
    "Offside rear tyre worn close to legal limit",
  ]);
  expect(lastMotFaults([])).toEqual([]);
});

it("gives a fault from an earlier failed test its own date", () => {
  const history = [
    test({
      completedDate: "2026-03-12",
      result: "FAILED",
      defects: [defect(TYRE, "rear_right_tyre", "MAJOR")],
    }),
    test({ testNumber: "2", completedDate: "2026-03-14", defects: [defect(DISCS)] }),
  ];
  expect(
    lastMotFaults(history).map(({ number, completedDate, seenBefore, question }) => [
      number,
      completedDate,
      seenBefore,
      question?.match(/since (.*?)[?,]/)?.[1],
    ]),
  ).toEqual([
    [1, "2026-03-14", [], "14 March 2026"],
    [2, "2026-03-12", [], "12 March 2026"],
  ]);
});

it.each([
  ["Front brake discs and pads", [DISCS]],
  ["Front discs/pads", [DISCS]],
  ["Front brake pads and clutch kit", ["Front brake pads worn, both"]],
  ["Front brake pads and sundry widgets", ["Front brake pads worn, both"]],
  ["Battery and alternator", ["Battery insecure"]],
  ["Full service and o/s/f drop link", ["Offside front drop link ball joint worn"]],
  ["Wiper blades and windscreen", ["Front windscreen wiper does not clear the windscreen"]],
  ["Front and rear discs/pads", ["Front brake discs worn, both", "Rear brake pads worn, both"]],
  ["Nearside and offside front tyre", ["Nearside front tyre worn"]],
  ["Front and rear discs", [DISCS]],
  ["4 new tyres, all four", [TYRE]],
  ["Front discs and pads, nearside rear tyre", ["Offside front brake disc worn"]],
])("says when only a part of the line is recorded: %s", (line, faults) => {
  const history = [test({ defects: faults.map((text) => defect(text)) })];
  expect(compareWithMot([line], latestFaults(history)).lines[0]!.kind).toBe("partly");
});

it("covers front and rear when both are recorded, and keeps a doubtful item beside a match", () => {
  const faults = latestFaults([
    test({
      defects: [
        defect("Front brake disc worn, both"),
        defect("Rear brake disc worn, both"),
        defect("Nearside front tyre worn"),
      ],
    }),
  ]);
  const { lines, notLinked } = compareWithMot(
    ["Front and rear discs", "Front brake disc and tyre"],
    faults,
  );
  expect(lines.map(({ kind }) => kind)).toEqual(["matched", "partly"]);
  expect(lines[1]!.maybe.map(({ number }) => number)).toEqual([3]);
  expect(notLinked).toEqual([]);
});

it.each([
  [
    "Front and rear discs/pads",
    [
      "Front brake discs and pads worn, both",
      "Rear brake discs worn, both",
      "Rear brake pads worn, both",
    ],
  ],
  ["Nearside and offside front tyre", ["Nearside front tyre worn", "Offside front tyre cut"]],
])("is recorded when every part and place is: %s", (line, faults) => {
  const history = [test({ defects: faults.map((text) => defect(text)) })];
  expect(compareWithMot([line], latestFaults(history)).lines[0]!.kind).toBe("matched");
});
