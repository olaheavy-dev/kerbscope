import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { partNameOf, partSpotFor } from "@/lib/vehicles/defectZones";
import { PICTURE_POINTS } from "@/lib/vehicles/picturePoints";
import { VEHICLE_ARCHETYPES } from "@/lib/vehicles/vehicleAssets";
import { placeNotes, placeOf } from "./place";
import { pinAnchor, realPartFor } from "./realParts";
import { MODELS } from "./shapes";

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
  ["Exhaust manifold leaking", always("exhaust_emissions")],
  ["Exhaust silencer leaking", always("exhaust_emissions")],
  ["Catalytic converter insecure", always("exhaust_emissions")],
  ["Exhaust carbon monoxide content exceeds limit", always("exhaust_emissions")],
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
      // With no marker, the page lists the item beside the car.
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
        expect(notes.at(-1), line.label).toBe("Those pins are in the middle.");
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
});

const BESIDE_THE_DISC = ["splash guard", "dust cover", "cover", "guard", "shield", "back plate"];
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
