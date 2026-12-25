import { expect, it } from "vitest";

import { findPlate } from "./plate";

it.each([
  ["yp17 kri", "YP17KRI", ""],
  ["YP17KRI", "YP17KRI", ""],
  ["Please check my car YP17 KRI", "YP17KRI", ""],
  ["Has YP17 KRI failed an MOT?", "YP17KRI", "Has YP17 KRI failed an MOT?"],
  ["a123 bcd", "A123BCD", ""],
  ["ABC 123D", "ABC123D", ""],
])("finds the plate in %j", (text, plate, question) => {
  expect(findPlate(text)).toEqual({ plate, question });
});

it.each([
  "What does P2002 mean?",
  "P2002",
  "My garage wants £306",
  "Is it Euro 6?",
  "MOT 2026",
  "",
])("finds no plate in %j", (text) => expect(findPlate(text)).toBeNull());
