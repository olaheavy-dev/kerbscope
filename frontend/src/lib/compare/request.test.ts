import { expect, it } from "vitest";

import { findComparison } from "@/lib/compare/request";

it.each<[string, [string, string]]>([
  ["YP17 KRI or MK15 CLI?", ["YP17KRI", "MK15CLI"]],
  ["yp17kri vs mk15cli", ["YP17KRI", "MK15CLI"]],
  ["YP17 KRI MK15 CLI", ["YP17KRI", "MK15CLI"]],
  ["Which has fewer faults, MK15 CLI or YP17 KRI?", ["MK15CLI", "YP17KRI"]],
  ["Is YP17 KRI cheaper to run than the one I saw, LD21 VWI?", ["YP17KRI", "LD21VWI"]],
  ["Compare YP17 KRI with A123 BCD", ["YP17KRI", "A123BCD"]],
  ["Is A123 BCD better than ABC 123D?", ["A123BCD", "ABC123D"]],
  ["YP17 KRI, ABZ 1234", ["YP17KRI", "ABZ1234"]],
  ["Compare YP17 KRI with my A123 BCD", ["YP17KRI", "A123BCD"]],
  ["Compare this A123 BCD to the YP17 KRI", ["A123BCD", "YP17KRI"]],
  ["Compare A123 BCD and my ABC 123D", ["A123BCD", "ABC123D"]],
  ["How does YP17 KRI compare with A123 BCD?", ["YP17KRI", "A123BCD"]],
  ["YP17 KRI or LD21 VWI, not a CLA 200D", ["YP17KRI", "LD21VWI"]],
])("reads two plates in %j", (text, plates) => {
  expect(findComparison(text)).toEqual({ plates });
  // The open car has no part in it.
  expect(findComparison(text, "SF14HTI")).toEqual({ plates });
});

it.each([
  "YP17 KRI",
  "YP17 KRI or yp17kri?",
  // The last letters and the year look like a plate from Northern Ireland.
  "YP17 KRI 2017",
  "Is YP17 KRI a good buy at 3500 with 45 mpg?",
  "Is YP17 KRI an A4 TDI?",
  "Is YP17 KRI a real A45 AMG?",
  "Is YP17 KRI a GLC 220D?",
  "Is YP17 KRI a CLA 200D or petrol?",
  "YP17 KRI or a C220 CDI?",
  "YP17 KRI or C220 CDI?",
  "Is YP17 KRI an X5 SUV?",
  "Does YP17 KRI have the V60 AWD system?",
  "Is YP17 KRI a Golf R32 DSG?",
  "YP17 KRI, my ref AZ 1234",
  "YP17 KRI and AZ 1234 is my ref",
  "YP17 KRI, F30 LCI, ok?",
  "Is YP17 KRI, GLK 220D, any good?",
  "YP17 KRI, M3 CSL, good?",
  "YP17 KRI, R56 JCW, ok?",
  "I want an SLC 180D, YP17 KRI, is it ok?",
  "YP17 KRI, AMG 63S?",
  "YP17 KRI with T5 THP engine",
  "Can you compare this garage quote for LD21 VWI?",
  "Compare the MOT costs",
  "How does the price compare?",
])("finds no comparison in %j", (text) => {
  expect(findComparison(text)).toBeNull();
  expect(findComparison(text, "SF14HTI")).toBeNull();
});

it.each([
  ["Compare two cars", undefined, { plate: null }],
  ["compare with another car?", "YP17KRI", { plate: null }],
  ["Compare it with MK15 CLI", "YP17KRI", { plates: ["YP17KRI", "MK15CLI"] }],
  ["How does it compare with MK15 CLI?", "YP17KRI", { plates: ["YP17KRI", "MK15CLI"] }],
  ["Compare mine with LD21 VWI", "YP17KRI", { plates: ["YP17KRI", "LD21VWI"] }],
  ["How does LD21 VWI compare with another car?", "YP17KRI", { plate: "LD21VWI" }],
  ["Compare it with MK15 CLI", undefined, { plate: "MK15CLI" }],
  ["Compare YP17 KRI with another car", "YP17KRI", { plate: null }],
  ["Compare LD21 VWI with another car", undefined, { plate: "LD21VWI" }],
  ["Compare LD21 VWI with another car", "YP17KRI", { plate: "LD21VWI" }],
])("reads %j with %j open", (text, open, request) => {
  expect(findComparison(text, open)).toEqual(request);
});
