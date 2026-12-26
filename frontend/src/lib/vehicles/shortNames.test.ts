import { expect, it } from "vitest";

import { shortName } from "@/lib/vehicles/shortNames";

it.each([
  [
    "Nearside and offside front brake disc worn, pitted or scored, but not seriously weakened",
    "Front brake discs worn or scored",
  ],
  [
    "Front Brake disc worn, pitted or scored, but not seriously weakened",
    "Front brake disc worn or scored",
  ],
  [
    "Nearside front suspension arm pin or bush worn but not resulting in excessive movement",
    "Front left suspension pin or bush worn",
  ],
  [
    "Offside Rear Tyre worn close to legal limit/worn on edge",
    "Rear right tyre close to the legal limit, or worn on its edge",
  ],
  [
    "Nearside Rear Tyre tread depth below requirements of 1.6mm",
    "Rear left tyre worn below the legal limit",
  ],
  ["Rear Brake pad(s) wearing thin", "Rear brake pads wearing thin"],
  ["Oil leak, but not excessive", "Oil leak, not excessive"],
  [
    "Windscreen damaged but not adversely affecting driver’s view",
    "Windscreen damaged, but not affecting the driver's view",
  ],
  ["Offside Rear Stop lamp(s) not working.", "Rear right brake light not working"],
  [
    "Nearside Front Windscreen wiper does not clear the  windscreen effectively",
    "Front left windscreen wiper not clearing the glass",
  ],
  ["Offside Rear Position lamp not working", "Rear right tail light not working"],
  ["Nearside Front Position lamp not working", "Front left side light not working"],
])("writes %s as %s", (text, name) => expect(shortName(text)?.name).toBe(name));

it.each([
  "Rear Brake pad(s) wearing thin both",
  "Nearside Rear Inner Tyre worn close to legal limit/worn on edge",
  "Nearside Front Outer Suspension arm pin or bush worn but not resulting in excessive movement",
  "both rear tyres worn smooth on inner edge",
  "Front Brake disc worn, pitted or scored, but seriously weakened",
  "Not a tyre worn close to legal limit",
  "Nearside and offside front windscreen damaged but not adversely affecting driver's view",
  "Coolant leak",
  "Nearside rear sill corroded within 30cm of suspension mounting",
  "",
])("leaves %s as the tester wrote it", (text) => expect(shortName(text)).toBeNull());

it("explains a part that few people know", () => {
  expect(shortName("Offside front coil spring fractured or broken")?.about).toMatch(/holds up/);
  expect(shortName("Offside front position lamp not working")?.about).toBeNull();
});
