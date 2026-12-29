import { describe, expect, it } from "vitest";

import { carPartOf, FAILED_PART_ICONS } from "./carParts";
import type { FaultPart } from "./faults";

it.each<[FaultPart, string, string]>([
  // The words name a part that has its own picture, and our pins keep it with another.
  ["suspension", "Nearside front track rod end ball joint has slight play", "steering"],
  ["suspension", "Offside front constant velocity joint gaiter split", "shafts"],
  ["suspension", "Nearside rear coil spring fractured or broken", "suspension"],
  ["suspension", "Front wheel bearing has slight play", "suspension"],
  ["tyres", "Road wheel slightly distorted", "wheels"],
  ["tyres", "Offside front wheel nut missing", "wheels"],
  ["tyres", "Nearside front tyre worn close to legal limit/worn on edge", "tyres"],
  ["engine", "Battery insecure", "battery"],
  ["engine", "Oil leak, but not excessive", "engine"],
  // An item with no one place on the car.
  ["other", "Nearside front seat belt slightly frayed", "belts"],
  ["other", "Horn not working", "horn"],
  ["other", "Audible warning control insecure", "horn"],
  ["other", "Fuel cap seal defective", "fuel"],
  ["other", "Steering wheel has slight play", "steering"],
  ["other", "Anti-lock braking system warning lamp indicates a fault", "brakes"],
  ["other", "Parking brake efficiency below requirements", "brakes"],
  ["other", "Tyre pressure monitoring system malfunction", "tyres"],
  ["other", "Spare wheel insecure", "wheels"],
  // A part of the anti-lock brakes, though our pins keep it with the wheel.
  ["tyres", "Nearside front wheel speed sensor damaged", "brakes"],
  ["other", "Wheel speed sensors missing or damaged", "brakes"],
  ["other", "Nearside front door will not open", "body"],
  // No fair picture. A person with a seat belt would say the wrong part about an airbag.
  ["other", "Airbag warning lamp indicates a fault", "other"],
  ["other", "Registration plate missing", "other"],
  ["other", "Driver's seat insecure", "other"],
  // The place decides: a stop lamp is a light, and not a brake.
  ["lights", "Nearside stop lamp not working", "lights"],
])("%s, %s: %s", (part, text, icon) => {
  expect(carPartOf({ part, text })).toBe(icon);
});

// Rust in the body is described by what it is near, or by what it can harm. The words come from DVSA's inspection
// manual (6.1.1, 6.2.2, 5.3.6 and 7.1.1) and from how testers write them. The icon must be the body, never the part nearby.
describe("damage to the body itself", () => {
  const subjects = [
    "Vehicle structure corroded",
    "Nearside rear sill excessively corroded",
    "Offside front inner wing corroded",
    "Front chassis leg corroded",
    "Body, cab or chassis corroded at mounting points",
    "Corrosion to offside rear sill",
    "The strength or continuity of the load bearing structure is significantly reduced",
    "A structural member corroded",
    "Rear floor corroded",
    "Nearside front wheel arch corroded",
    "A main load-bearing structural member fractured",
    "Excessive corrosion to nearside inner sill",
    "Heavily corroded rear chassis",
    "NSR sill rusted through",
    "O/S/F inner wing holed",
    "Slight corrosion to underbody",
    "Rear sub-frame corroded",
    "Nearside A-pillar corroded",
    "Hole in the front floor",
    "Near-side sill corroded",
    "Near side rear chassis rusted",
    "Corrosion at rear sill",
    "Rust under the front floor",
  ];
  const nearby = [
    "",
    " to the extent that steering or braking is likely to be adversely affected",
    " within 30cm of a seat belt mounting",
    " within 30cm of any sub-frame, spring or suspension component mounting",
    " near the fuel tank",
    " beside the wheel",
    " behind the battery",
    " near the parking brake cable",
    " by the drive shaft",
    " so that steering or braking is affected",
    ", next to a seat belt anchorage",
    " at the seatbelt anchorage",
    " under the brake servo",
    " in the area of the steering rack",
    " affecting the suspension mounting",
  ];
  const places: FaultPart[] = ["body", "suspension", "tyres", "brakes", "other"];

  it.each(subjects)("%s", (subject) => {
    for (const near of nearby)
      for (const part of places)
        expect(carPartOf({ part, text: subject + near }), `${part}: ${subject}${near}`).toBe(
          "body",
        );
  });

  // DVSA 5.3.3 (a): "insecurely attached to chassis or axle" is about the part, whatever it is.
  const attached = [
    ...["Anti-roll bar", "Wishbone", "Damper", "Strut", "Drop link", "Shock absorber", "Arm"],
    ...["Linkage", "Ball joint", "Control rod", "Leaf spring", "A suspension component"],
  ];
  const states = [
    ...["insecure to chassis", "insecurely attached to chassis or axle", "detached from sub-frame"],
    ...["fouling the floor", "corroded", "corroded at the chassis mounting", "fractured near sill"],
  ];
  it.each(attached)("%s stays with the suspension", (name) => {
    for (const state of states)
      expect(carPartOf({ part: "suspension", text: `Front ${name} ${state}` }), state).toBe(
        "suspension",
      );
  });

  it.each<[FaultPart, string, string]>([
    ["other", "Body modification likely to adversely affect braking or steering", "body"],
    ["other", "Master cylinder corroded on bulkhead", "other"],
    ["brakes", "Rear brakepipe corroded at chassis", "brakes"],
    ["brakes", "Handbrake cable corroded at floor", "brakes"],
    ["suspension", "Front CV boot split at sub-frame", "shafts"],
    ["other", "ABS sensor cable corroded at chassis", "brakes"],
    ["other", "Rear seatbelt mounting corroded at floor", "belts"],
    ["suspension", "A spring insecurely attached to chassis or axle", "suspension"],
    ["suspension", "Front suspension arm mounting corroded near the sill", "suspension"],
    ["other", "Seat belt anchorage loose", "belts"],
    ["brakes", "Nearside rear brake pipe corroded near the chassis", "brakes"],
    ["other", "Fuel tank corroded", "fuel"],
    ["other", "Rear door seat belt not working", "belts"],
    ["other", "Bumper mounted horn insecure", "horn"],
    ["other", "Body mounted steering damper worn", "steering"],
    ["other", "Chassis control warning lamp on", "other"],
    ["other", "Rear body control module fault", "other"],
    ["other", "Driver's seat has a defective structure", "other"],
    ["tyres", "Tyres on the same axle of different structure", "tyres"],
    ["suspension", "Rear sub-frame mounting bush worn", "suspension"],
  ])("%s, %s: still %s", (part, text, icon) => {
    expect(carPartOf({ part, text })).toBe(icon);
  });
});

it("gives each place and each of DVSA's groups the picture of that part", () => {
  const places: FaultPart[] = [
    ...(["brakes", "tyres", "suspension", "lights", "glass"] as const),
    ...(["mirrors", "engine", "exhaust", "body", "other"] as const),
  ];
  expect(places.map((part) => `${part}: ${carPartOf({ part, text: "" })}`)).toEqual([
    ...["brakes: brakes", "tyres: tyres", "suspension: suspension", "lights: lights"],
    ...["glass: windscreen", "mirrors: mirrors", "engine: engine", "exhaust: exhaust"],
    ...["body: body", "other: other"],
  ]);
  const others = Object.entries(FAILED_PART_ICONS).filter(([group, icon]) => group !== icon);
  expect(Object.fromEntries(others)).toEqual({ view: "windscreen", leaks: "exhaust" });
});

it("reads a very long text at once", () => {
  const started = performance.now();
  carPartOf({ part: "other", text: "front nearside corroded ".repeat(2000) });
  expect(performance.now() - started).toBeLessThan(200);
});
