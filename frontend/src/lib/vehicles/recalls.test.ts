import { expect, it } from "vitest";

import { isRecallQuestion, oneOf, shortened } from "@/lib/vehicles/recalls";

it.each([
  "Any recalls on this car?",
  "Has it been recalled?",
  "Is there a safety recall?",
  "Is there an outstanding recall on it?",
  "recall check",
  "Recall?",
  "Can I ask for the recall letter",
  "What recalls does this car have?",
])("answers %s from the records", (text) => expect(isRecallQuestion(text)).toBe(true));

it.each([
  "What is a recall?",
  "What does a safety recall mean?",
  "What are recalls?",
  "I can't recall the mileage",
  "I recall that the seller said it was new",
  "Is the brake disc serious?",
])("leaves %s to the assistant", (text) => expect(isRecallQuestion(text)).toBe(false));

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
  ["FIESTA", "a Fiesta"],
])("writes %s as %s", (model, text) => expect(oneOf(model)).toBe(text));

it("cuts a long text at a word, and leaves a short one", () => {
  expect(shortened("Short.", 20)).toBe("Short.");
  expect(shortened("The steering, may fail at speed", 14)).toBe("The steering...");
  expect(shortened("The steering, may fail at speed", 19)).toBe("The steering, may...");
});
