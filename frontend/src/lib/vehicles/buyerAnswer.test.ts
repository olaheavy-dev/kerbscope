import { describe, expect, it } from "vitest";
import { buyerAnswer } from "./buyerAnswer";
import { motProblem } from "./checks";

const TODAY = "2026-12-24";

describe("buyerAnswer", () => {
  const test = (result = "PASSED", severities: string[] = [], completedDate = "2026-03-14") => ({
    completedDate,
    result,
    odometerAvailable: true,
    expiryDate: result === "PASSED" ? `${Number(completedDate.slice(0, 4)) + 1}-03-13` : null,
    defects: severities.map((severity, index) => ({ severity, text: `Fault ${index + 1}.` })),
  });
  const audit = (change: {
    motStatus?: string;
    taxStatus?: string;
    motExpiryDate?: string | null;
    taxDueDate?: string | null;
    motHistory?: ReturnType<typeof test>[];
    motHistoryRead?: boolean;
    ulezStatus?: "Compliant" | "NotCompliant" | "Unknown";
    clockingDetected?: boolean;
    clockingFlags?: string[];
  }) => ({
    vehicle: {
      motStatus: change.motStatus ?? "Valid",
      taxStatus: change.taxStatus ?? "Taxed",
      motExpiryDate: change.motExpiryDate ?? null,
      taxDueDate: change.taxDueDate ?? null,
    },
    motHistory: change.motHistory ?? [test("PASSED", [], "2025-03-14"), test()],
    motHistoryRead: change.motHistoryRead ?? true,
    verification: {
      ulezStatus: change.ulezStatus ?? ("Compliant" as const),
      ulezCompliant: true,
      ulezReason: "Reason from the API.",
      clockingDetected: change.clockingDetected ?? false,
      clockingFlags: change.clockingFlags ?? [],
    },
  });
  const older = test("PASSED", [], "2025-03-14");
  const answer = (change: Parameters<typeof audit>[0]) => buyerAnswer(audit(change), TODAY);
  const DROP = "Odometer dropped by 23,500 miles between 2024-05-01 and 2025-05-01.";
  const failed = { motHistory: [older, test("FAILED", ["MAJOR"])] };

  it("says nothing worrying only when every check ran and found nothing", () => {
    expect(answer({})).toEqual({
      tone: "clear",
      headline: "Nothing worrying on its records",
      reasons: ["It passed its latest MOT on 14 March 2026."],
    });
  });

  it.each([
    [
      "the mileage went down",
      { clockingDetected: true, clockingFlags: [DROP] },
      "warning",
      "Walk away unless the seller can explain the mileage",
      "Odometer dropped by 23,500 miles between 1 May 2024 and 1 May 2025. That can mean clocking, a changed dial or a typing mistake.",
    ],
    [
      "the mileage went down and the API gives no detail",
      { clockingDetected: true },
      "warning",
      "Walk away unless the seller can explain the mileage",
      "The mileage went down between two tests. That can mean clocking, a changed dial or a typing mistake.",
    ],
    [
      "the latest MOT is a fail",
      { motHistory: [older, test("FAILED")] },
      "warning",
      "Do not buy it until the MOT faults are fixed",
      "The latest MOT (14 March 2026) was a fail.",
    ],
    [
      "a pass lists a dangerous item",
      { motHistory: [older, test("PASSED", ["DANGEROUS"])] },
      "warning",
      "Do not buy it until the MOT faults are fixed",
      "The latest MOT (14 March 2026) recorded 1 item: Fault 1.",
    ],
    [
      "the MOT is not valid",
      { motStatus: "Not valid", motHistory: [older, older] },
      "warning",
      "Ask for a new MOT before you buy",
      "The MOT is not valid.",
    ],
    [
      "the MOT history was not read",
      { motHistory: [], motHistoryRead: false },
      "neutral",
      "We cannot answer yet, because the MOT history could not be checked",
      "Mileage could not be checked because no MOT history was available.",
    ],
    [
      "the latest MOT has one advisory",
      { motHistory: [older, test("PASSED", ["ADVISORY"])] },
      "attention",
      "Worth a look, but ask about 1 thing from the last MOT",
      "The latest MOT (14 March 2026) recorded 1 item: Fault 1.",
    ],
    [
      "the latest MOT has five items",
      { motHistory: [older, test("PASSED", Array(5).fill("MINOR"))] },
      "attention",
      "Worth a look, but ask about 5 things from the last MOT",
      "The latest MOT (14 March 2026) recorded 5 items: Fault 1; Fault 2; Fault 3; and 2 more.",
    ],
    [
      "the car is off the road",
      { taxStatus: "SORN" },
      "attention",
      "Worth a look, but check the running costs",
      "The car is declared off the road (SORN).",
    ],
    [
      "the car is untaxed",
      { taxStatus: "Untaxed" },
      "attention",
      "Worth a look, but check the running costs",
      "The car is not taxed.",
    ],
    [
      "the car is not taxed for the road",
      { taxStatus: "Not Taxed for on Road Use" },
      "attention",
      "Worth a look, but check the running costs",
      "The car is not taxed.",
    ],
    [
      "the tax date has passed",
      { taxDueDate: "2026-12-01" },
      "attention",
      "Worth a look, but check the running costs",
      "The tax was due on 1 December 2026. Check that it was paid.",
    ],
    [
      "the car fails ULEZ",
      { ulezStatus: "NotCompliant" as const },
      "attention",
      "Worth a look, but check the running costs",
      "It does not meet the ULEZ standard. Reason from the API.",
    ],
  ])("answers when %s", (_, change, tone, headline, reason) => {
    expect(answer(change)).toEqual({ tone, headline, reasons: [reason] });
  });

  it.each([
    [
      "the MOT status",
      { motStatus: "Unknown", motHistory: [older, { ...test(), expiryDate: null }] },
      "The MOT status is not known.",
    ],
    ["the tax status", { taxStatus: "Unknown" }, "The tax status is not known."],
    [
      "the latest result",
      { motHistory: [older, test("UNKNOWN")] },
      "The result of the latest MOT (14 March 2026) is not recorded.",
    ],
    [
      "ULEZ",
      { ulezStatus: "Unknown" as const },
      "The ULEZ status is not known. Reason from the API.",
    ],
    [
      "a second mileage reading",
      { motHistory: [test()] },
      "There are not enough mileage readings to compare.",
    ],
    [
      "any test, on a new car",
      { motHistory: [] },
      "There are not enough mileage readings to compare.",
    ],
  ])("never counts a missing answer as good: %s", (_, change, reason) => {
    expect(answer(change)).toEqual({
      tone: "neutral",
      headline: "Nothing worrying found, but we could not check everything",
      reasons: [reason],
    });
  });

  it("answers with the most important finding and still lists the others in order", () => {
    const everything = answer({
      ...failed,
      clockingDetected: true,
      clockingFlags: [DROP],
      motStatus: "Not valid",
      taxStatus: "Untaxed",
      ulezStatus: "Unknown",
    });
    expect(everything.headline).toBe("Walk away unless the seller can explain the mileage");
    expect(everything.reasons.map((reason) => reason.slice(0, 22))).toEqual([
      "Odometer dropped by 23",
      "The latest MOT (14 Mar",
      "The latest MOT (14 Mar",
      "The MOT is not valid.",
      "The car is not taxed.",
      "The ULEZ status is not",
    ]);
  });

  it("does not hide an unread history behind a cost", () => {
    const change = { motHistory: [], motHistoryRead: false, taxStatus: "Untaxed" };
    expect(answer(change).headline).toMatch(/^We cannot answer yet/);
  });

  it("does not count items from an older test, or items fixed at the test station", () => {
    const history = [test("FAILED", ["MAJOR"], "2025-03-14"), test("PASSED", ["PRS"])];
    expect(answer({ motHistory: history }).tone).toBe("clear");
  });

  it("does not trust the word Valid once the expiry date has passed", () => {
    const stale = [test("PASSED", [], "2024-03-14"), older];
    expect(answer({ motExpiryDate: "2026-12-23", motHistory: stale }).reasons).toEqual([
      "The MOT ran out on 23 December 2026.",
    ]);
    expect(answer({ motExpiryDate: TODAY, motHistory: stale }).tone).toBe("clear");
    // Only DVSA has the new test, so the older DVLA date does not count.
    expect(answer({ motExpiryDate: "2026-03-13" }).tone).toBe("clear");
  });

  it.each(["Not valid", "Expired"])(
    "says when DVLA's %s disagrees with a newer DVSA pass, instead of calling the MOT invalid",
    (motStatus) => {
      const renewed = [older, test("PASSED", [], "2026-12-24")];
      expect(answer({ motStatus, motExpiryDate: "2026-12-22", motHistory: renewed })).toEqual({
        tone: "attention",
        headline: "Worth a look, but check the MOT record first",
        reasons: [
          "DVLA says the MOT is not valid, but DVSA has a pass on 24 December 2026 that lasts until 13 March 2027. DVLA's record may be behind.",
        ],
      });
      expect(motProblem(audit({ motStatus, motHistory: renewed }), TODAY)).toBeNull();
    },
  );

  it("still calls the MOT invalid when the DVSA pass has run out or the latest test failed", () => {
    for (const motHistory of [[older], [older, test("FAILED")]]) {
      expect(motProblem(audit({ motStatus: "Not valid", motHistory }), TODAY)).toBe(
        "The MOT is not valid.",
      );
    }
  });

  it("uses a current DVSA pass when DVLA has no MOT status", () => {
    expect(answer({ motStatus: "No details held by DVLA" }).tone).toBe("clear");
  });
});
