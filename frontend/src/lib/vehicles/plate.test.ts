import { expect, it } from "vitest";

import { findPlate } from "./plate";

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
