import { expect, it } from "vitest";

import { isReportCardQuestion } from "@/lib/reportCard/question";

it.each([
  "Make a report card",
  "Report card",
  "Can I see the report card for this car?",
  "Save this as a PDF",
  "Download the report",
  "Can I share the results?",
  "Print a summary of this car",
])("makes the card for %s", (text) => expect(isReportCardQuestion(text)).toBe(true));

it.each([
  "Is this a good buy?",
  "Write a letter and save it as a PDF",
  "Download the V5C as a PDF",
  "Can I save money on this car?",
  "What does the MOT report say?",
  "The garage sent me a report, does it make sense?",
  "Is the car in the picture real?",
])("leaves %s to the assistant", (text) => expect(isReportCardQuestion(text)).toBe(false));
