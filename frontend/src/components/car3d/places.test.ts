import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { partNameOf, partSpotFor } from "@/lib/vehicles/defectZones";
import { PICTURE_POINTS } from "@/lib/vehicles/picturePoints";
import { VEHICLE_ARCHETYPES } from "@/lib/vehicles/vehicleAssets";
import { markedEnd, placeNotes, placeOf } from "./place";
import { pinAnchor, realPartFor } from "./realParts";
import { MODELS, measuresOf } from "./shapes";

const ENDS = { "": null, "Front ": "front", "Rear ": "rear", "Front and rear ": null } as const;
const SIDES = ["", "Nearside ", "Offside ", "Nearside and offside "] as const;
type EndWords = keyof typeof ENDS;

const atWheel = (many: string) => (end: EndWords) => (ENDS[end] ? `${ENDS[end]}_${many}` : many);
const always = (zone: string) => () => zone;

/**
 * Each part that can be at either end of a car, in the zone that the API gives it. A windscreen, a
 * rear window and a door mirror are each in one place, and a sill runs along the car.
 */
const PARTS: readonly (readonly [words: string, zone: (end: EndWords) => string])[] = [
  ["Brake disc worn", atWheel("brakes")],
  ["Brake hose damaged", atWheel("brakes")],
  ["Tyre worn close to legal limit", atWheel("tyres")],
  ["Coil spring fractured or broken", atWheel("suspension")],
  ["Fog lamp not working", (end) => (ENDS[end] === "rear" ? "rear_lights" : "front_lights")],
  ["Oil leak, but not excessive", always("engine_bay")],
  ["Coolant leak", always("engine_bay")],
  ["Battery insecure", always("engine_bay")],
  ["Exhaust has a major leak of exhaust gases", always("exhaust_emissions")],
  ["Exhaust mounting defective", always("exhaust_emissions")],
  ["Exhaust silencer leaking", always("exhaust_emissions")],
  ["Catalytic converter insecure", always("exhaust_emissions")],
  ["Sub-frame corroded", always("chassis_underbody")],
];
const LINES = PARTS.flatMap(([words, zoneFor]) =>
  (Object.keys(ENDS) as EndWords[]).flatMap((end) =>
    SIDES.map((side) => ({
      label: side + end + words,
      zone: zoneFor(end),
      end: ENDS[end],
      side,
      endWords: end,
    })),
  ),
);
const itemOf = ({ zone, label }: { zone: string; label: string }) => ({
  number: 7,
  zone,
  label,
  place: placeOf(zone, label),
});
const PICTURE_WHERE = "Those pins are on the side, or at the end, that you can see best.";
const NO_END = "The MOT text does not say front or rear for item 7, or names both.";
const NOT_SURE = "We could not tell from the MOT text which end of the car item 7 is at.";
/** These can be anywhere along the car, and we can miss a wording, so the page speaks for itself. */
const isAlongTheCar = (zone: string) => /engine_bay|exhaust/.test(zone);
const noEndNote = (zone: string, end: string) =>
  isAlongTheCar(zone) && end !== "Front and rear " ? NOT_SURE : NO_END;

describe("a marker never says more than the record", () => {
  it.each(VEHICLE_ARCHETYPES)("on the 3D %s", (name) => {
    for (const line of LINES) {
      const item = itemOf(line);
      const [x, , z] = pinAnchor(name, item).position;
      if (line.end === "front") expect(x, line.label).toBeGreaterThan(0);
      if (line.end === "rear") expect(x, line.label).toBeLessThan(0);
      if (line.end === null) {
        expect(Math.abs(x), line.label).toBe(0);
        expect(placeNotes([item]), line.label).toEqual(
          expect.arrayContaining([
            noEndNote(line.zone, line.endWords),
            "Those pins are in the middle.",
          ]),
        );
      }
      const way = { "Nearside ": -1, "Offside ": 1 }[line.side as string] ?? 0;
      // Fewer details than the record gives is fine. A side that it does not give is not.
      expect([0, way], line.label).toContain(Math.sign(z) + 0);
    }
  });

  it.each(Object.keys(PICTURE_POINTS))("on the %s picture", (key) => {
    const car = PICTURE_POINTS[key]!;
    for (const line of LINES) {
      const spot = partSpotFor(car, line.zone, line.label);
      // The page lists a sub-frame beside the car. Every other part has a marker.
      if (line.zone === "chassis_underbody") {
        expect(spot, line.label).toBeNull();
        continue;
      }
      expect(spot, line.label).not.toBeNull();
      if (!spot) continue;
      // The far side of the car stands about this far to the left in every picture.
      const middle = car.sill[0] - (line.side === "Offside " ? 32 : 0);
      if (line.end === "front") expect(spot.x, line.label).toBeLessThan(middle);
      if (line.end === "rear") expect(spot.x, line.label).toBeGreaterThan(middle);
      if (line.end !== null) continue;
      const notes = placeNotes([itemOf(line)], PICTURE_WHERE);
      expect(notes, line.label).toContain(noEndNote(line.zone, line.endWords));
      if (/engine_bay|exhaust/.test(line.zone)) {
        // Clear of both wheels, or the pin would seem to be on one.
        expect(spot.x - car.frontWheel[0], line.label).toBeGreaterThan(15);
        expect(car.rearWheel[0] - spot.x, line.label).toBeGreaterThan(15);
        expect(spot.hidden, line.label).toBe(true);
        expect(notes, line.label).toContain("Those pins are in the middle.");
        expect(notes, line.label).not.toContain(PICTURE_WHERE);
      }
    }
  });
});

it.each(Object.keys(PICTURE_POINTS))(
  "puts every MOT example at its end of the %s picture",
  (key) => {
    // "realParts.test.ts" checks the same rows on the six 3D shapes.
    const examples = JSON.parse(
      readFileSync(
        join(process.cwd(), "../backend/tests/Kerbscope.UnitTests/Data/mot-parts.json"),
        "utf8",
      ),
    ) as { text: string; zone: string; side: string | null; end: string | null }[];
    // Each front line of an oil leak or an exhaust is also tried at the rear.
    const rows = examples
      .filter(({ end, zone }) => end !== null && zone !== "windscreen")
      .flatMap((row) =>
        /engine_bay|exhaust/.test(row.zone)
          ? [row, { ...row, text: row.text.replace("Front", "Rear"), end: "rear" }]
          : [row],
      );
    expect(rows.some(({ text }) => text === "Rear Oil leak, but not excessive")).toBe(true);
    const car = PICTURE_POINTS[key]!;
    for (const { text, zone, side, end } of rows) {
      const spot = partSpotFor(car, zone, text)!;
      const middle = car.sill[0] - (side === "offside" ? 32 : 0);
      expect(end === "front" ? middle - spot.x : spot.x - middle, text).toBeGreaterThan(0);
      // The word beside the pin must not say another place.
      if (end === "rear") expect(partNameOf(zone, text), text).not.toBe("Engine bay");
    }
  },
);

it.each(VEHICLE_ARCHETYPES)(
  "keeps parts ahead of the tailpipe off the tailpipe of the %s",
  (name) => {
    const { points, measures } = MODELS[name];
    const tailpipe = points.exhaust?.[0] ?? -measures.halfLength;
    for (const end of ["", "Front ", "Rear "])
      for (const part of [
        "Exhaust manifold leaking",
        "Exhaust leaking at rear of manifold",
        "Centre exhaust silencer leaking",
        "Catalytic converter insecure",
        "Exhaust mid pipe holed",
      ]) {
        const item = itemOf({ zone: "exhaust_emissions", label: end + part });
        expect(pinAnchor(name, item).position[0] - tailpipe, end + part).toBeGreaterThan(0.3);
      }
  },
);

it("believes a text that names the centre, the back box or the engine", () => {
  const at = (zone: string, label: string) => ({
    x: pinAnchor("Saloon", itemOf({ zone, label })).position[0],
    notes: placeNotes([itemOf({ zone, label })], PICTURE_WHERE),
  });
  expect(at("exhaust_emissions", "Centre exhaust silencer leaking")).toEqual({ x: 0, notes: [] });
  for (const label of ["Exhaust back box leaking", "Exhaust tailpipe insecure"]) {
    const { x, notes } = at("exhaust_emissions", label);
    expect(x).toBeLessThan(-1);
    expect(notes).toEqual([]);
  }
  for (const label of [
    "Engine MIL inoperative or indicates a malfunction",
    "Oil leak from the engine",
  ]) {
    const { x, notes } = at("engine_bay", label);
    expect(x).toBeGreaterThan(1);
    expect(notes).toEqual([]);
    expect(partSpotFor(PICTURE_POINTS.Saloon!, "engine_bay", label)?.hidden).toBe(false);
  }
});

it("says which pins are in the middle of a picture and which are on the side you can see", () => {
  const items = [
    ["front_brakes", "Front brake disc worn"],
    ["exhaust_emissions", "Exhaust leaking"],
    ["engine_bay", "Oil leak"],
  ].map(([zone, label], index) => ({
    ...itemOf({ zone: zone!, label: label! }),
    number: index + 1,
  }));
  expect(placeNotes(items, PICTURE_WHERE)).toEqual([
    "The MOT text does not give the side for item 1.",
    PICTURE_WHERE,
    "We could not tell from the MOT text which end of the car items 2 and 3 are at.",
    "Those pins are in the middle.",
  ]);
});

it("does not call the back of the car the engine bay", () => {
  expect(partNameOf("engine_bay", "Rear Oil leak, but not excessive")).toBe("Underneath");
  expect(partNameOf("engine_bay", "Oil leak, but not excessive")).toBe("Underneath");
  expect(partNameOf("engine_bay", "Front Oil leak, but not excessive")).toBe("Engine bay");
  expect(partNameOf("engine_bay", "Engine oil leak")).toBe("Engine bay");
  for (const end of ["", "Front ", "Rear "]) {
    expect(partNameOf("engine_bay", end + "Battery insecure")).toBe("Battery");
    expect(partNameOf("engine_bay", end + "Coolant leak")).toBe("Coolant");
  }
  expect(partNameOf("engine_bay", "Oil and coolant leak")).toBe("Underneath");
});

const BESIDE_THE_DISC = [
  ...["", "splash", "dust"].flatMap((kind) =>
    ["guard", "shield", "cover"].flatMap((thing) =>
      kind ? [" ", "-", ""].map((join) => kind + join + thing) : [thing],
    ),
  ),
  ...["back", "backing"].flatMap((kind) => [" ", "-", ""].map((join) => `${kind}${join}plate`)),
];
it.each(BESIDE_THE_DISC)("lights no disc for the %s beside it", (neighbour) => {
  for (const disc of ["disc", "disk", "discs"])
    for (const fault of ["insecure", "corroded", "missing"])
      expect(
        realPartFor(
          "front_left_brake",
          `Nearside front brake ${disc} ${neighbour} ${fault}`,
          MODELS.Hatchback,
        ),
      ).toBeNull();
});

it("lights no pipe for the manifold, which is on the engine", () => {
  const lit = (label: string) => realPartFor("exhaust_emissions", label, MODELS.Hatchback);
  expect(lit("Exhaust manifold leaking")).toBeNull();
  expect(lit("Exhaust has a minor leak of exhaust gases")).not.toBeNull();
});

// "Rear" can describe a part and not the car. No pattern in the code knows these parts and remarks,
// so the tests below try the rule and not a list of words.
const UNKNOWN_PARTS = ["differential", "heat exchanger", "transfer box", "swirl pot"];
const REMARKS = ["", ", noisy when hot", " (seen on the ramp)", ", engine running"];
const FAULTS = [
  ["engine_bay", "Oil leak"],
  ["engine_bay", "Coolant leak"],
  ["exhaust_emissions", "Exhaust leaking"],
] as const;
const TIED: readonly ((end: string, part: string) => string)[] = [
  (end, part) => `at ${end} of ${part}`,
  (end, part) => `at the ${end} of the ${part}`,
  (end, part) => `${end} of ${part}`,
  (end, part) => `from ${part} ${end}`,
  (end, part) => `from ${end} ${part}`,
];
const JOINS = [
  " and ",
  " & ",
  " + ",
  "/",
  ", ",
  "; ",
  ". ",
  " plus ",
  " to ",
  " and nearside ",
].concat(" and also at the exhaust ");
const END_OF_CAR: readonly ((end: string, part: string) => string)[] = [
  (end) => `at ${end}`,
  (end) => `towards the ${end}`,
  (end) => `on nearside ${end}`,
  (end) => end,
  (end, part) => `at ${part} ${end} of vehicle`,
  (end, part) => `from ${part} at the ${end}`,
  (end, part) => `at ${part}, ${end} of the car`,
  (end) => `at ${end} of underside`,
  (end) => `at the ${end} of the exhaust system`,
];

it("tries parts and remarks that no pattern knows", () => {
  const code = readFileSync(join(process.cwd(), "src/components/car3d/place.ts"), "utf8");
  for (const word of [...UNKNOWN_PARTS, "noisy", "ramp", "running"])
    expect(code).not.toContain(word);
});

describe.each(VEHICLE_ARCHETYPES)("the end of a part and the end of the car, on the %s", (name) => {
  const car = PICTURE_POINTS[name]!;
  const mark = (zone: string, label: string) => ({
    x: pinAnchor(name, itemOf({ zone, label })).position[0],
    spot: partSpotFor(car, zone, label)!,
    notes: placeNotes([itemOf({ zone, label })], PICTURE_WHERE),
  });
  const expectMiddle = (zone: string, label: string, note = NOT_SURE) => {
    const { x, spot, notes } = mark(zone, label);
    expect(Math.abs(x), label).toBe(0);
    expect(spot.x, label).toBe(car.sill[0]);
    expect(notes, label).toEqual([note, "Those pins are in the middle."]);
  };
  const expectEnd = (zone: string, label: string, end: string) => {
    const { x, spot, notes } = mark(zone, label);
    expect(Math.sign(x), label).toBe(end === "front" ? 1 : -1);
    expect(Math.sign(car.sill[0] - spot.x), label).toBe(end === "front" ? 1 : -1);
    expect(notes, label).toEqual([]);
  };

  it("does not take the end of a part for the end of the car", () => {
    for (const [zone, fault] of FAULTS)
      for (const part of [...UNKNOWN_PARTS, "gearbox", "silencer", "catalytic converter"])
        for (const end of ["front", "rear", "back"])
          for (const remark of REMARKS)
            for (const tie of TIED) {
              // A rear silencer is the back box.
              if (part === "silencer" && tie(end, part).endsWith(`from ${end} ${part}`)) continue;
              expectMiddle(zone, `${fault} ${tie(end, part)}${remark}`);
            }
  });

  it("believes the end of the car", () => {
    for (const [zone, fault] of FAULTS)
      for (const part of UNKNOWN_PARTS)
        for (const end of ["front", "rear"])
          for (const remark of REMARKS) {
            for (const say of END_OF_CAR)
              expectEnd(zone, `${fault} ${say(end, part)}${remark}`, end);
            const End = end === "front" ? "Front" : "Rear";
            expectEnd(zone, `${End} ${fault}${remark}`, end);
            expectEnd(zone, `Nearside ${End} ${fault} from ${part}${remark}`, end);
            for (const other of ["front", "rear"])
              expectEnd(zone, `${End} ${fault} at ${other} of ${part}${remark}`, end);
          }
  });

  it("stays at the engine", () => {
    for (const end of ["front", "rear", "back"])
      for (const tie of TIED.slice(0, 4)) {
        expectEnd("engine_bay", `Oil leak ${tie(end, "engine")}`, "front");
        for (const part of ["manifold", "exhaust manifold", "engine"])
          expectEnd("exhaust_emissions", `Exhaust leaking ${tie(end, part)}`, "front");
      }
    for (const label of [
      "Oil leak, but not excessive rear of engine",
      "Engine rear mounting deteriorated",
      "Rear engine mounting deteriorated",
    ])
      expectEnd("engine_bay", label, "front");
    expectEnd("exhaust_emissions", "Rear Exhaust manifold leaking", "front");
  });

  it("does not mark an engine fault at the front when the text puts it at the rear of the car", () => {
    // In the middle with the note, or at the rear.
    const expectNotFront = (zone: string, label: string) => {
      if (mark(zone, label).x === 0) expectMiddle(zone, label);
      else expectEnd(zone, label, "rear");
    };
    for (const [zone, fault] of [
      ["engine_bay", "Engine oil leak"],
      ["engine_bay", "Oil leak from engine"],
      ["exhaust_emissions", "Exhaust manifold leaking"],
    ] as const)
      for (const whole of ["vehicle", "the vehicle", "car", "the car", "underside"])
        for (const say of ["to rear of", "at rear of", "towards the rear of", ", rear of"])
          for (const remark of REMARKS) expectNotFront(zone, `${fault} ${say} ${whole}${remark}`);
    expectMiddle("engine_bay", "Engine oil leak to rear of vehicle");
    // The picture has one more note for the offside.
    expect(mark("engine_bay", "Engine oil leak to offside rear of vehicle").x).toBe(0);
  });

  it("does not take an end that follows a part for the end of the car", () => {
    for (const [zone, fault] of FAULTS)
      for (const part of [...UNKNOWN_PARTS, "gearbox", "radiator", "silencer"])
        for (const end of ["front", "rear"])
          for (const say of [`${fault} ${part} ${end}`, `${fault} (8.4.1 (a) (i)) ${part} ${end}`])
            expectMiddle(zone, say);
    for (const end of ["front", "rear"]) expectMiddle("engine_bay", `Oil leak engine ${end}`);
  });

  it("does not pick one end when the text names both", () => {
    for (const [zone, fault] of [
      ...FAULTS,
      ["exhaust_emissions", "Exhaust mountings perished"],
    ] as const)
      for (const pair of [
        "front and rear",
        "rear and front",
        "front to rear",
        "front & rear",
        "front/rear",
      ])
        for (const say of [
          pair,
          `at ${pair}`,
          `from ${pair}`,
          `${pair} of vehicle`,
          `at the ${pair}`,
        ])
          for (const remark of REMARKS) expectMiddle(zone, `${fault} ${say}${remark}`, NO_END);
  });

  it("does not pick one place when the text joins two", () => {
    const PLACES = {
      front: ["front pipe", "front joint", "manifold"],
      centre: ["centre section", "middle pipe"],
      rear: ["rear box", "rear section", "back box", "tailpipe"],
    };
    const groups = Object.values(PLACES);
    for (const ones of groups)
      for (const others of groups.filter((group) => group !== ones))
        for (const one of ones)
          for (const other of others)
            for (const join of JOINS)
              for (const say of [
                `Exhaust leaking (6.1.2 (a)) ${one}${join}${other}`,
                `Exhaust ${one}${join}${other} leaking`,
                `Exhaust leaking at ${one}${join}${other}`,
              ]) {
                const { x, notes } = mark("exhaust_emissions", say);
                expect(Math.abs(x), say).toBe(0);
                expect(notes[0] ?? "no note", say).toMatch(
                  /^(?:We could not tell .*|The MOT text .* or names both\.)$/,
                );
              }
    for (const label of [
      "Exhaust leaking front pipe, rear box",
      "Rear Exhaust leaking and front pipe",
    ])
      expectMiddle("exhaust_emissions", label, NO_END);
    for (const label of [
      "Engine oil leak and rear differential leak",
      "Oil leak from engine and rear axle",
    ])
      expectMiddle("engine_bay", label);
    // Two names for one end are one place.
    for (const label of [
      "Exhaust rear box and tailpipe leaking",
      "Exhaust leaking (6.1.2 (a)) rear box and rear joint",
    ])
      expectEnd("exhaust_emissions", label, "rear");
    expectEnd("engine_bay", "Oil leak from engine and gearbox", "front");
    // An engine has a front and a rear too, and it stays in its one place.
    for (const label of [
      "Engine mountings deteriorated front and rear",
      "Front and rear engine mountings deteriorated",
      "Engine front and rear mountings deteriorated",
      "Oil leak from engine front and rear",
    ])
      expectEnd("engine_bay", label, "front");
    expectMiddle("engine_bay", "Oil leak from engine and at rear");
    // The slash of "n/s" joins nothing.
    expectEnd("exhaust_emissions", "Rear Exhaust leaking n/s centre joint", "rear");
  });

  it("does not take what the engine is doing for a place", () => {
    for (const state of ["start up", "idle", "running", "acceleration", "overrun", "tickover"])
      for (const say of [
        `on engine ${state}`,
        `at engine ${state}`,
        `at engine-${state}`,
        `(6.1.2 (a)) engine ${state}`,
      ])
        expectMiddle("exhaust_emissions", `Exhaust leaking ${say}`);
  });

  it("reads the wordings from the review", () => {
    for (const [label, end] of [
      ["Rear Exhaust leaking when engine running", "rear"],
      ["Rear Exhaust silencer holed, noisy with engine running", "rear"],
      ["Rear Exhaust mounting insecure, engine undertray fitted", "rear"],
      ["Exhaust leaking at rear of system", "rear"],
      ["Exhaust leaking at silencer rear of vehicle", "rear"],
      ["Exhaust rear silencer leaking", "rear"],
    ] as const)
      expectEnd("exhaust_emissions", label, end);
    for (const [label, end] of [
      ["Rear Oil leak from differential, engine oil level ok", "rear"],
      ["Oil leak from gearbox front of vehicle", "front"],
      ["Oil leak at rear of underside", "rear"],
    ] as const)
      expectEnd("engine_bay", label, end);
    expectMiddle(
      "exhaust_emissions",
      "Front and rear Exhaust leaking at front of silencer",
      NO_END,
    );
    expectMiddle("exhaust_emissions", "Exhaust corroded and blowing smoke at centre joint");
    expectMiddle("exhaust_emissions", "Exhaust centre and rear sections corroded");
  });

  it("reads the tester's own words beside the rule number", () => {
    const gases = "Exhaust has a major leak of exhaust gases";
    for (const [zone, label, end] of [
      ["exhaust_emissions", `${gases} (6.1.2 (a)) rear silencer holed`, "rear"],
      ["exhaust_emissions", `${gases} Rear silencer (6.1.2 (a))`, "rear"],
      ["exhaust_emissions", `${gases} Rear joint (6.1.2 (a))`, "rear"],
      ["exhaust_emissions", `${gases} (6.1.2 (a)) back box`, "rear"],
      ["exhaust_emissions", `${gases} (6.1.2 (a)) manifold gasket`, "front"],
      ["engine_bay", "Oil leak, but not excessive (8.4.1 (a) (i)) engine sump", "front"],
      ["engine_bay", "Oil leak, but not excessive (8.4.1 (a) (i)) - engine oil from sump", "front"],
      ["engine_bay", "Fluid leaking excessively (8.4.1 (a) (i)) engine area", "front"],
      // The leading words of the record win.
      ["engine_bay", "Rear Oil leak (8.4.1 (a) (i)) engine sump", "rear"],
      ["exhaust_emissions", `Front ${gases} (6.1.2 (a)) rear silencer`, "front"],
      ["exhaust_emissions", `Rear ${gases} Front pipe (6.1.2 (a))`, "rear"],
    ] as const)
      expectEnd(zone, label, end);
    for (const part of UNKNOWN_PARTS)
      for (const end of ["front", "rear"])
        expectMiddle("exhaust_emissions", `${gases} (6.1.2 (a)) ${end} of ${part}`);
    expectMiddle("engine_bay", "Oil leak (8.4.1 (a) (i)) engine undertray fitted");
    expect(mark("exhaust_emissions", `${gases} Centre section (6.1.2 (a))`).notes).toEqual([]);
  });

  it("does not count an engine that is not at fault as the place of a leak", () => {
    for (const engine of [
      ...["cover", "tray", "undertray", "under tray", "under-tray"].flatMap((cover) => [
        `engine ${cover} fitted`,
        `engine and gearbox ${cover} fitted`,
        `engine/gearbox ${cover} fitted`,
      ]),
      "engine oil level ok",
      "engine running",
    ])
      expectMiddle("engine_bay", `Oil leak, ${engine}`);
    expectMiddle("engine_bay", "Engine undertray insecure");
    expectMiddle("engine_bay", "Oil leak from engine undertray");
  });

  it("keeps a reading at the tailpipe, with no note", () => {
    for (const label of [
      "Exhaust carbon monoxide content exceeds limit",
      "Exhaust carbon monoxide content after 2nd fast idle exceeds default limits",
      "Exhaust emits dense blue smoke",
      "Exhaust emits an excessive level of metered smoke",
      "Exhaust lambda reading outside specified limits",
      "Exhaust emissions exceed limits",
      "Exhaust gas analysis failed",
      "Exhaust CO content at idle excessive",
      "Exhaust emissions test not completed because engine smoke is excessive",
    ]) {
      const { x, spot, notes } = mark("exhaust_emissions", label);
      expect(x, label).toBe(-measuresOf(name).halfLength);
      expect(spot.x, label).toBeGreaterThan(car.sill[0]);
      expect(notes, label).toEqual([]);
    }
    for (const label of ["Lambda sensor insecure", "Emission control equipment missing"])
      expectMiddle("exhaust_emissions", label);
    for (const fault of ["blowing", "holed", "corroded"])
      expectMiddle("exhaust_emissions", `Exhaust ${fault}, smoke seen`);
  });

  it("says that the picture hides an offside fault under the middle", () => {
    const { notes } = mark("exhaust_emissions", "Offside Exhaust leaking");
    expect(notes.at(-1)).toBe("Item 7 is on the offside, which this picture hides.");
    const inThree = placeNotes([
      itemOf({ zone: "exhaust_emissions", label: "Offside Exhaust leaking" }),
    ]);
    expect(inThree.join(" ")).not.toContain("hides");
    expect(mark("exhaust_emissions", "Nearside Exhaust leaking").notes.join(" ")).not.toContain(
      "hides",
    );
  });
});

it("keeps the written end for the words, and marks the manifold at the engine", () => {
  const label = "Nearside Rear Exhaust manifold leaking";
  expect(placeOf("exhaust_emissions", label)).toEqual({ side: "nearside", end: "rear" });
  expect(
    pinAnchor("Hatchback", itemOf({ zone: "exhaust_emissions", label })).position[0],
  ).toBeGreaterThan(0);
});

it("lights the pipe for a rear leak with the engine running", () => {
  const label = "Rear Exhaust leaking when engine running";
  expect(realPartFor("exhaust_emissions", label, MODELS.Hatchback)).not.toBeNull();
});

// The engine has one place, which must not win over words that put the fault elsewhere on the car (#459).
describe("a mark never stands at an end that the words deny", () => {
  const samples = (
    JSON.parse(
      readFileSync(
        join(process.cwd(), "../backend/tests/Kerbscope.UnitTests/Data/mot-parts.json"),
        "utf8",
      ),
    ) as { text: string; zone: string }[]
  )
    .filter(({ zone }) => /engine_bay|exhaust|chassis/.test(zone))
    .map(({ text, zone }) => [zone, text.replace(/^(?:Front|Rear) /, "")] as const);
  const faults = [
    ...new Map(
      [
        ...samples,
        ["engine_bay", "Engine oil leak"],
        ["engine_bay", "Oil leak from engine"],
        ["engine_bay", "Coolant leak"],
        ["engine_bay", "Battery insecure"],
        ["engine_bay", "Fluid leaking excessively (8.4.1 (a) (i)) engine area"],
        ["engine_bay", "Oil leak, but not excessive (8.4.1 (a) (i)) - rocker cover gasket"],
        ["exhaust_emissions", "Exhaust manifold leaking"],
        ["exhaust_emissions", "Exhaust has a minor leak of exhaust gases (6.1.2 (a))"],
        ["exhaust_emissions", "Exhaust mounting insecure rubbers perished (6.1.2 (b))"],
        ["exhaust_emissions", "Exhaust emissions exceed limits (8.2.1.2 (b))"],
        ["exhaust_emissions", "Catalytic converter insecure"],
        ["chassis_underbody", "Sub-frame corroded"],
        ["chassis_underbody", "Floor panel corroded"],
        ["chassis_underbody", "Sill corroded"],
      ].map(([zone, text]) => [text!, zone!] as const),
    ),
  ];
  const WORDS = {
    front: ["front"],
    rear: ["rear", "back", "rear end", "back end"],
    middle: ["middle", "centre"],
  };
  const SIDES = ["nearside", "offside", "n/s", "o/s", "near side"];
  const AFTER: readonly ((words: string) => string)[] = [
    ...["vehicle", "the vehicle", "the car", "underside"].flatMap((whole) =>
      ["", "to ", "at the ", "towards the ", ", "].map(
        (say) => (words: string) => ` ${say}${words} of ${whole}`,
      ),
    ),
    ...["at", "at the", "to", "to the", "towards the", "from the"].map(
      (say) => (words: string) => ` ${say} ${words}`,
    ),
    ...SIDES.flatMap((side) => [
      (words: string) => ` to ${side} ${words} of vehicle`,
      (words: string) => ` to ${words} ${side} of vehicle`,
      (words: string) => ` at the ${words} ${side}`,
      (words: string) => ` at ${side} ${words}, noisy`,
    ]),
  ];
  const denies = (place: string, x: number) =>
    place === "front" ? x < 0 : place === "rear" ? x > 0 : x !== 0;
  const wrongMarks = (lines: readonly (readonly [string, string, string])[]) =>
    VEHICLE_ARCHETYPES.flatMap((name) =>
      lines
        .filter(([zone, label, place]) =>
          denies(place, pinAnchor(name, itemOf({ zone, label })).position[0]),
        )
        .map(([, label]) => label),
    );

  it("when they follow the part", () => {
    const lines = faults.flatMap(([fault, zone]) =>
      Object.entries(WORDS).flatMap(([place, all]) =>
        all.flatMap((words) => AFTER.map((say) => [zone, fault + say(words), place] as const)),
      ),
    );
    expect([...new Set(wrongMarks(lines))].slice(0, 20)).toEqual([]);
  });

  it("when they come before the part, or end a leak", () => {
    const lines = faults.flatMap(([fault, zone]) =>
      Object.entries(WORDS).flatMap(([place, all]) =>
        all.flatMap((words) => [
          [zone, `At the ${words} of vehicle, ${fault}`, place] as const,
          // "Rear engine mounting" is the engine's own end, and "middle" alone is not said first.
          ...(/engine|manifold/i.test(fault) || place === "middle"
            ? []
            : [
                [zone, `${words} ${fault}`, place] as const,
                [zone, `Nearside ${words} ${fault}`, place] as const,
              ]),
          ...(/leak/i.test(fault) && !/mount/i.test(fault)
            ? ["", ", noisy"].flatMap((remark) => [
                [zone, `${fault}, ${words}${remark}`, place] as const,
                [zone, `${fault}, nearside ${words}${remark}`, place] as const,
              ])
            : []),
        ]),
      ),
    );
    expect([...new Set(wrongMarks(lines))].slice(0, 20)).toEqual([]);
  });

  it("keeps the place of words that name no end", () => {
    for (const name of VEHICLE_ARCHETYPES)
      for (const [label, zone] of faults) {
        const at = (text: string) => pinAnchor(name, itemOf({ zone, label: text })).position[0];
        for (const side of SIDES) expect(at(`${label} to ${side}`), label).toBe(at(label));
      }
  });

  it("keeps the engine's own ends, and says why a mark is in the middle", () => {
    for (const label of [
      "Engine mounting excessively worn (6.1.6 (a) (i)) rear",
      "Engine mounting insecure, rear",
      "Oil leak from back of engine",
      "Engine oil leak at the rear of the engine",
      "Engine oil leak at rear of vehicle engine bay",
      "Engine oil leak at rear of car engine",
    ])
      expect(markedEnd("engine_bay", label), label).toBe("front");
    for (const label of [
      "Engine oil leak at the rear",
      "Engine oil leak to rear",
      "Engine oil leak at rear end of vehicle",
      "Engine oil leak to NSR of vehicle",
      "Engine oil leak at the back of the car",
      "Engine oil leak, but not excessive (8.4.1 (a) (i)) at the rear",
    ])
      expect(placeNotes([itemOf({ zone: "engine_bay", label })]).join(" "), label).toContain(
        "which end",
      );
  });

  // A second part has its own place, which says nothing about the first.
  it("is not denied by the place of another part", () => {
    // An underbody part and a smoke or gas reading take their end from any words, as before.
    const ownPlace = faults.filter(
      ([fault, zone]) => zone !== "chassis_underbody" && !/emissions/i.test(fault),
    );
    const lines = ownPlace.flatMap(([fault, zone]) =>
      ["", "Front ", "Rear "].flatMap((first) =>
        ["front", "rear", "back"].flatMap((other) =>
          [
            `, ${other} of vehicle corroded`,
            `, ${other} of the car has corrosion`,
            ` and ${other} of underside damaged`,
            `. ${other} of vehicle sill corroded`,
          ].map((more) => ({ zone, alone: first + fault, label: first + fault + more })),
        ),
      ),
    );
    expect(
      lines
        .filter(({ zone, alone }) => markedEnd(zone, alone) !== null)
        .filter(({ zone, alone, label }) => markedEnd(zone, label) !== markedEnd(zone, alone))
        .map(({ label }) => label)
        .slice(0, 20),
    ).toEqual([]);
  });
});
