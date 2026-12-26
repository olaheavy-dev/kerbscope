import { expect, it } from "vitest";

import type { MotTestRecord } from "@/lib/vehicles/auditClient";

import { thingsToAsk } from "./garageMessage";

const mot = (defects: [text: string, severity?: string][], over = {}) =>
  ({
    testNumber: "2",
    completedDate: "2026-03-14",
    result: "PASSED",
    odometerMiles: 1,
    defects: defects.map(([text, severity = "ADVISORY"]) => ({ text, severity, zone: "general" })),
    ...over,
  }) as MotTestRecord;
const ask = (text: string, history: MotTestRecord[]) => {
  const [thing] = thingsToAsk({ lines: [{ text, amount: 321 }], history, sums: null });
  return [thing!.question, thing!.isSuggested];
};
const DISCS = "Front brake disc worn, both.";
const ON = "The MOT on 14 March 2026 recorded “Front brake disc worn, both”";

it.each([
  ["Front discs", [mot([[DISCS]])], `${ON}. Is this work for that?`, false],
  ["Front discs and pads", [mot([[DISCS]])], `${ON}. What is the rest of this line for?`, true],
  [
    "Discs",
    [mot([[DISCS]])],
    "Can you tell me exactly which part this is for, and why it is needed?",
    true,
  ],
  ["Oil change", [mot([[DISCS]])], "Why is this needed, and can you show me?", true],
  ["Labour", [mot([[DISCS]])], "What does this cover, and why is it needed?", true],
  ["Front discs", [], "What does this cover, and why is it needed?", false],
  [
    "Front discs",
    [mot([[DISCS, "PRS"]])],
    `${ON}, and says that it was put right at the test station. Why is this needed again?`,
    true,
  ],
  [
    "Front discs",
    [mot([[DISCS, "MAJOR"]], { testNumber: "1", result: "FAILED" }), mot([])],
    "The car failed its MOT on 14 March 2026 with “Front brake disc worn, both”, then passed a retest that day. Why is this needed now?",
    true,
  ],
  [
    "Front discs",
    [
      mot([[DISCS, "MAJOR"]], { testNumber: "1", completedDate: "2026-03-12", result: "FAILED" }),
      mot([]),
    ],
    "The car failed its MOT on 12 March 2026 with “Front brake disc worn, both”, then passed on 14 March 2026. Why is this needed now?",
    true,
  ],
])("%s: asks the right question", (text, history, question, isSuggested) => {
  expect(ask(text, history)).toEqual([`${text}: ${question}`, isSuggested]);
});

it("says which failed test each fault came from", () => {
  const failed = (completedDate: string, text: string) =>
    mot([[text, "MAJOR"]], { testNumber: completedDate, completedDate, result: "FAILED" });
  const history = [
    failed("2026-03-02", DISCS),
    failed("2026-03-12", "Front brake pads worn, both"),
    mot([]),
  ];
  expect(ask("Front discs and pads", history)[0]).toContain(
    "failed its MOT on 2 March 2026 with “Front brake disc worn, both” and on 12 March 2026 with “Front brake pads worn, both”, then passed on 14 March 2026.",
  );
});

it("lists several faults in one sentence", () => {
  const history = [mot([["Front tyre worn, both"], ["Rear tyre worn, both"], ["Rear tyres cut"]])];
  expect(ask("Front and rear tyres", history)[0]).toContain(
    "recorded “Front tyre worn, both”, “Rear tyre worn, both” and “Rear tyres cut”.",
  );
});

it.each([
  [true, false],
  [false, true],
])("does not suggest a question about rounding (%s)", (mayBeRounding, isSuggested) => {
  const sums = { question: "Can you explain the difference?", mayBeRounding };
  const [thing, line] = thingsToAsk({ lines: [{ text: "", amount: 54.85 }], history: [], sums });
  expect(thing!.isSuggested).toBe(isSuggested);
  expect(line!.question).toMatch(/^The line for £54\.85: /);
});
