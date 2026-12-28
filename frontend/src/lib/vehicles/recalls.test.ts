import { expect, it } from "vitest";

import { isQuickRecallQuestion, isRecallQuestion, oneOf, shortened } from "@/lib/vehicles/recalls";

const PLAIN = [
  "Any recalls on this car?",
  "Has it been recalled?",
  "Is there a safety recall?",
  "Is there an outstanding recall on it?",
  "recall check",
  "Recall?",
  "Can I ask for the recall letter",
  "What recalls does this car have?",
  "What are the recalls?",
  "What is the recall?",
  "Is there an airbag recall?",
  "Any Takata recall?",
  "Is it under recall?",
  "Has it had its recall done?",
  "How much does a recall repair cost?",
  "Is the right airbag under recall?",
  "What recalls does it have?",
];

it.each(PLAIN)("answers %s from the records", (text) => expect(isRecallQuestion(text)).toBe(true));

it.each([
  "What is a recall?",
  "What does a safety recall mean?",
  "What are recalls?",
  "I can't recall the mileage",
  "I recall that the seller said it was new",
  "Is the brake disc serious?",
  "What does an outstanding recall mean?",
  "What is a manufacturer recall?",
  "What does it mean if a car is recalled?",
  "How do recalls work?",
  "Can I reject it? I got a recall letter last week",
  "Write a recall letter to the dealer",
  "Can I reject the car because of a recall?",
  "The dealer refused to do the recall repair, what are my rights?",
  "Write a letter about the recall repair",
  "The seller recalled that the clutch was new. Is that likely?",
  "Was the car recalled and is the MOT valid?",
])("leaves %s to the assistant", (text) => expect(isRecallQuestion(text)).toBe(false));

const FORD = { make: "FORD", model: "FIESTA", registrationNumber: "YP17 KRI" };

it.each(PLAIN)("needs no AI for %s", (text) => {
  expect(isQuickRecallQuestion(text, FORD)).toBe(true);
  expect(isQuickRecallQuestion(text)).toBe(true);
});

it.each([
  "Any recalls on my Ford Fiesta?",
  "Are there recalls for the Fiesta's brakes?",
  "Any recalls on YP17 KRI?",
  "any recalls on yp17kri",
  "What’s the recall on this car?",
  "Has this vehicle got any open safety recalls, please?",
])("needs no AI for %s with that car open", (text) =>
  expect(isQuickRecallQuestion(text, FORD)).toBe(true),
);

it.each([
  "Any recalls on my washing machine?",
  "Has my washing machine been recalled?",
  "is there a recall on tesco hummus",
  "Any recalls on my Golf?",
  "Any recalls on AB12 CDE?",
  "Any recalls on thsi car?",
  "Есть recall?",
  "What is a recall?",
])("does not answer %s at once", (text) => expect(isQuickRecallQuestion(text, FORD)).toBe(false));

it("knows the open car's model in the ways that people write it", () => {
  const honda = { make: "HONDA", model: "CR-V", registrationNumber: "AB12 CDE" };
  expect(isQuickRecallQuestion("Any recalls on the CR-V?", honda)).toBe(true);
  expect(isQuickRecallQuestion("Any recalls on the CRV?", honda)).toBe(true);
  expect(isQuickRecallQuestion("Any recalls on my Fiesta?")).toBe(false);
});

it.each([
  ["GOLF", "a Golf"],
  ["ASTRA", "an Astra"],
  ["3 SERIES", "a 3 Series"],
  ["X5", "an X5"],
  ["CR-V", "a CR-V"],
  ["MX-5", "an MX-5"],
  ["C CLASS", "a C Class"],
  ["500", "a 500"],
  ["UP", "a Up"],
  ["I10", "an I10"],
  ["MINI", "a Mini"],
  ["MOKKA", "a Mokka"],
  ["XC60", "an XC60"],
  ["LEAF", "a Leaf"],
  ["MAZDA 3", "a Mazda 3"],
  ["MG 4", "an MG 4"],
  ["FIESTA", "a Fiesta"],
])("writes %s as %s", (model, text) => expect(oneOf(model)).toBe(text));

it("cuts a long text at a word, and leaves a short one", () => {
  expect(shortened("Short.", 20)).toBe("Short.");
  expect(shortened("The steering, may fail at speed", 14)).toBe("The steering...");
  expect(shortened("The steering, may fail at speed", 19)).toBe("The steering, may...");
});
