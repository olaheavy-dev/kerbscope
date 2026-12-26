import { expect, it } from "vitest";

import { findPlate, findTwoPlates } from "./plate";

it.each([
  ["yp17 kri", "YP17KRI"],
  ["YP17KRI", "YP17KRI"],
  ["YP17-KRI", "YP17KRI"],
  ["YP17  KRI", "YP17KRI"],
  ["yp 17 kri", "YP17KRI"],
  ["Please check my car YP17 KRI", "YP17KRI"],
  ["a123 bcd", "A123BCD"],
  ["ABC 123D", "ABC123D"],
  ["abz 1234", "ABZ1234"],
])("reads %j as a plate and nothing else", (text, plate) => {
  expect(findPlate(text)).toEqual({ plate, question: "" });
});

it.each([
  ["Has YP17 KRI failed an MOT?", "YP17KRI"],
  ["has yp17kri failed an mot", "YP17KRI"],
  ["Is A123 BCD ok?", "A123BCD"],
  ["Is ABC-123D ok?", "ABC123D"],
  ["Has YP 17 KRI failed an MOT?", "YP17KRI"],
  ["has yp 17 kri failed an mot", "YP17KRI"],
  ["Has MY 17 KRI failed an MOT?", "MY17KRI"],
  ["is ld-21-vwi ok", "LD21VWI"],
  ["Has ABZ 1234 failed an MOT?", "ABZ1234"],
  ["Has ABZ1234 failed an MOT?", "ABZ1234"],
  ["has abz 1234 failed an mot", "ABZ1234"],
  ["Is AIG 45 ok?", "AIG45"],
])("finds the plate in the question %j", (text, plate) => {
  expect(findPlate(text)).toEqual({ plate, question: text });
});

it.each([
  "What does P2002 mean?",
  "P2002",
  "My garage wants £306",
  "Is it Euro 6?",
  "MOT 2026",
  "Any garage in SW19 for brakes?",
  "any garage in sw19 for brakes",
  "I live in LS12 and need an MOT",
  "Is a BD18 van exempt?",
  "My BD18 has rust",
  "My YP17 car",
  "BMW 320d",
  "BMW 118I",
  "E10 car",
  "Kia 2019",
  "Is the M25 MOT garage good?",
  "is 45 mpg realistic",
  "IS 45 MPG REALISTIC",
  "0 to 60 mph",
  "can I return it in 14 day window",
  "I bought it in 2019",
  "IT FAILED IN 2019",
  "Is my GTI 2019 ok?",
  "Is a Zoe 50 any good?",
  "MG ZS 2019",
  "it did 2000 miles",
  "",
])("finds no plate in %j", (text) => expect(findPlate(text)).toBeNull());

it.each([
  ["YP17 KRI LD21 VWI", ["YP17KRI", "LD21VWI"]],
  ["yp17kri vs ld21vwi", ["YP17KRI", "LD21VWI"]],
  ["Which is better, YP17 KRI or A123 BCD?", ["YP17KRI", "A123BCD"]],
  ["Is A123 BCD better than YP17 KRI?", ["A123BCD", "YP17KRI"]],
  ["YP17 KRI, yp17kri and ABZ 1234", ["YP17KRI", "ABZ1234"]],
])("finds two plates in %j, in the order they were typed", (text, plates) => {
  expect(findTwoPlates(text)).toEqual(plates);
});

it.each([
  "YP17 KRI",
  "YP17 KRI or yp17kri?",
  // The last letters and the year look like a plate from Northern Ireland.
  "YP17 KRI 2017",
  "Is YP17 KRI a good buy at 3500 with 45 mpg?",
  "Compare two cars",
])("finds no second car in %j", (text) => {
  expect(findTwoPlates(text)).toBeNull();
});
