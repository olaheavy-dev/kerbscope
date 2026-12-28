import { expect, it } from "vitest";
import { comparisonFor } from "./partWords";

it.each([
  [
    "front_left_brake",
    "Nearside and offside front brake disc worn, pitted or scored, but not seriously weakened",
    "ADVISORY",
    "disc",
  ],
  ["rear_brakes", "Rear brake discs worn", "MAJOR", "disc"],
  ["tyres", "Nearside Front Tyre tread depth below requirements of 1.6mm", "DANGEROUS", "tyre"],
  ["front_right_tyre", "Offside front tyre worn down to wear bars", "MAJOR", "tyre"],
  ["front_right_suspension", "Offside Front Coil spring fractured or broken", "MAJOR", "spring"],
  ["rear_suspension", "Rear coil spring broken", "FAIL", "spring"],
  ["front_left_suspension", "Nearside front suspension arm bush split", "MAJOR", "bush"],
  ["rear_suspension", "Rear suspension bush rubber split", "MAJOR", "bush"],
] as const)("offers the matching example for %s %s", (zone, text, severity, part) => {
  expect(comparisonFor({ zone, text, severity })).toBe(part);
  expect(comparisonFor({ zone, text, severity: "PRS" })).toBeNull();
  expect(comparisonFor({ zone: "general", text, severity })).toBeNull();
  expect(comparisonFor({ zone, text: "Not " + text, severity })).toBeNull();
});

it.each([
  ["front_brakes", "Brake hose to disc damaged"],
  ["front_brakes", "Front brake disc shield worn"],
  ["front_brakes", "Brake disc cracked"],
  ["front_brakes", "Brake disc not worn"],
  ["front_brakes", "Brake disc and pad worn"],
  ["front_brakes", ""],
  ["tyres", "Tyre pressure warning"],
  ["tyres", "Nail in tyre"],
  ["tyres", "Rear tyre worn close to legal limit/worn on edge"],
  ["tyres", "Tyre has ply or cords exposed"],
  ["rear_suspension", "Coil spring mounting broken"],
  ["rear_suspension", "Spring mounting"],
  ["rear_suspension", "Leaf spring fractured"],
  ["front_suspension", "Suspension arm pin or bush worn but not resulting in excessive movement"],
  ["front_suspension", "Suspension arm bush worn"],
  ["front_suspension", "Bush dust cover split"],
])("leaves out unsupported examples for %s %s", (zone, text) => {
  for (const severity of ["MAJOR", "ADVISORY"])
    expect(comparisonFor({ zone, text, severity })).toBeNull();
});

it.each([
  ["tyres", "Tyre worn to wear bars"],
  ["rear_suspension", "Coil spring broken"],
  ["front_suspension", "Suspension arm bush split"],
])("does not illustrate a severe failure for a warning about %s", (zone, text) => {
  for (const severity of ["MINOR", "ADVISORY", "UNKNOWN"])
    expect(comparisonFor({ zone, text, severity })).toBeNull();
});
