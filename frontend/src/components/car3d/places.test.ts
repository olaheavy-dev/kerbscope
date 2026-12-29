import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { partNameOf, partSpotFor } from "@/lib/vehicles/defectZones";
import { PICTURE_POINTS } from "@/lib/vehicles/picturePoints";
import { VEHICLE_ARCHETYPES } from "@/lib/vehicles/vehicleAssets";
import { placeNotes, placeOf } from "./place";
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
    SIDES.map((side) => ({ label: side + end + words, zone: zoneFor(end), end: ENDS[end], side })),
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
          expect.arrayContaining([NO_END, "Those pins are in the middle."]),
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
      expect(notes, line.label).toContain(NO_END);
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
  for (const label of ["Engine MIL inoperative or indicates a malfunction", "Oil leak (engine)"]) {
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
    "The MOT text does not say front or rear for items 2 and 3, or names both.",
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

// "Rear" can describe a part and not the car: the rear of an engine is still under the bonnet.
const TIED: readonly ((end: string, part: string) => string)[] = [
  (end, part) => `at ${end} of ${part}`,
  (end, part) => `at the ${end} of the ${part}`,
  (end, part) => `${end} of ${part}`,
  (end, part) => `from ${part} ${end}`,
];
const PART_ENDS = ["front", "rear", "back"].flatMap((end) =>
  TIED.map((tie) => [end, tie] as const),
);

describe.each(VEHICLE_ARCHETYPES)("an end that belongs to a part, on the %s", (name) => {
  const car = PICTURE_POINTS[name]!;
  const mark = (zone: string, label: string) => ({
    x: pinAnchor(name, itemOf({ zone, label })).position[0],
    spot: partSpotFor(car, zone, label)!,
    notes: placeNotes([itemOf({ zone, label })], PICTURE_WHERE),
  });

  it("stays at the engine", () => {
    const lines = [
      ...PART_ENDS.map(([end, tie]) => ["engine_bay", `Oil leak ${tie(end, "engine")}`]),
      ...PART_ENDS.flatMap(([end, tie]) =>
        ["manifold", "exhaust manifold", "engine"].map((part) => [
          "exhaust_emissions",
          `Exhaust leaking ${tie(end, part)}`,
        ]),
      ),
      ["engine_bay", "Oil leak, but not excessive rear of engine"],
      ["engine_bay", "Engine rear mounting deteriorated"],
      ["engine_bay", "Rear engine mounting deteriorated"],
      ["engine_bay", "Engine undertray insecure"],
    ] as const;
    for (const [zone, label] of lines) {
      const { x, spot, notes } = mark(zone!, label!);
      expect(x, label).toBeGreaterThan(0);
      expect(spot.x, label).toBeLessThan(car.sill[0] - 15);
      expect(notes, label).toEqual([]);
      expect(placeOf(zone!, label!).end, label).toBeNull();
    }
  });

  it("goes under the middle when the part can be anywhere", () => {
    const fault = {
      engine_bay: ["Oil leak", ["gearbox", "sump", "battery"]],
      exhaust_emissions: ["Exhaust leaking", ["silencer", "catalytic converter", "DPF"]],
    } as const;
    for (const [zone, [words, parts]] of Object.entries(fault))
      for (const part of parts)
        for (const [end, tie] of PART_ENDS) {
          const label = `${words} ${tie(end, part)}`;
          const { x, spot, notes } = mark(zone, label);
          expect(Math.abs(x), label).toBe(0);
          expect(spot.x, label).toBe(car.sill[0]);
          // "Does not say front or rear" would be untrue here.
          expect(notes, label).toEqual([
            "The MOT text does not say which end of the car item 7 is at.",
            "Those pins are in the middle.",
          ]);
        }
  });

  it("believes the end of the car", () => {
    for (const [zone, label] of [
      ["engine_bay", "Rear Oil leak, but not excessive"],
      ["engine_bay", "Oil leak at rear"],
      ["engine_bay", "Oil leak at rear of vehicle"],
      ["engine_bay", "Rear Oil leak at front of gearbox"],
      ["engine_bay", "Rear Oil leak, engine undertray fitted"],
      ["exhaust_emissions", "Exhaust leaking at rear of the car"],
      ["exhaust_emissions", "Exhaust corroded at rear of exhaust"],
      ["exhaust_emissions", "Exhaust rear silencer leaking"],
      ["exhaust_emissions", "Rear exhaust silencer leaking"],
    ] as const) {
      expect(mark(zone, label).x, label).toBeLessThan(0);
      expect(mark(zone, label).spot.x, label).toBeGreaterThan(car.sill[0]);
    }
  });

  it("does not count an engine cover as the place of a leak", () => {
    for (const cover of ["cover", "tray", "undertray", "under tray", "under-tray", "undercover"]) {
      const { x, notes } = mark("engine_bay", `Oil leak, engine ${cover} fitted`);
      expect(Math.abs(x), cover).toBe(0);
      expect(notes, cover).toContain(NO_END);
    }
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
      expect(mark("exhaust_emissions", label).notes, label).toContain(NO_END);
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
