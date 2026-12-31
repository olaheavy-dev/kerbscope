import { type AnswerAudit, buyerAnswer, HEADLINES, RULES } from "@/lib/vehicles/buyerAnswer";

import { shortAnswerOf, shortAnswerWords } from "./shortAnswer";

const TODAY = "2026-12-24";
const audit = (defects: number, taxStatus = "Taxed"): AnswerAudit => ({
  vehicle: { motStatus: "Valid", taxStatus, motExpiryDate: null, taxDueDate: null },
  motHistory: ["2025-03-14", "2026-03-14"].map((completedDate, at) => ({
    completedDate,
    result: "PASSED",
    odometerAvailable: true,
    expiryDate: `${2026 + at}-03-13`,
    defects: at
      ? Array.from({ length: defects }, (_, n) => ({ severity: "ADVISORY", text: `Fault ${n}.` }))
      : [],
  })),
  motHistoryRead: true,
  verification: {
    ulezStatus: "Compliant",
    ulezCompliant: true,
    ulezReason: "",
    clockingDetected: false,
    clockingFlags: [],
  },
});

it("gives back the headline that the card had", () => {
  for (const car of [audit(0), audit(1), audit(2), audit(0, "SORN")]) {
    const { tone, headline } = buyerAnswer(car, TODAY);
    expect(shortAnswerWords(shortAnswerOf(car, TODAY))).toMatchObject({ tone, headline });
  }
  expect(shortAnswerOf(audit(2), TODAY)).toEqual({ code: "items", count: 2 });
  expect(shortAnswerOf(audit(0), TODAY)).toEqual({ code: "clear" });
  expect(shortAnswerOf(audit(1_200), TODAY)).toEqual({ code: "items", count: 999 });
});

it("has words for every rule, and none for a code that it does not know", () => {
  for (const code of RULES)
    expect(shortAnswerWords({ code, count: code === "items" ? "3" : null })?.headline).toBeTruthy();
  expect(shortAnswerWords({ code: "mileage" })).toEqual(HEADLINES.mileage);
  for (const code of ["", "toString", "buy it", "items"])
    expect(shortAnswerWords({ code })).toBeNull();
  expect(shortAnswerWords(null)).toBeNull();
});
