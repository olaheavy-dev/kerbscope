import { expect, it } from "vitest";

import { carPartOf } from "./carParts";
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
