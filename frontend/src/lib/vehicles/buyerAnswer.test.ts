import { describe, expect, it } from "vitest";
import { answerLines, buyerAnswer, HEADLINES, RULES, type Rule } from "./buyerAnswer";
import type { MileageAndUlezReport, RecallStatus } from "./auditClient";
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
    markedForExport?: boolean;
    ulezStatus?: MileageAndUlezReport["ulezStatus"];
    clockingDetected?: boolean;
    clockingFlags?: string[];
    recall?: RecallStatus | null;
  }) => ({
    recall: change.recall,
    vehicle: {
      motStatus: change.motStatus ?? "Valid",
      taxStatus: change.taxStatus ?? "Taxed",
      motExpiryDate: change.motExpiryDate ?? null,
      taxDueDate: change.taxDueDate ?? null,
      markedForExport: change.markedForExport ?? false,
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
  const DROP = "The mileage went down from 82,400 on 2024-05-01 to 58,900 on 2025-05-01.";
  const failed = { motHistory: [older, test("FAILED", ["MAJOR"])] };

  it("says no current problems only when every check ran and found nothing", () => {
    expect(answer({})).toMatchObject({
      tone: "clear",
      headline: "No current problems on its official records",
      reasons: ["It passed its latest MOT on 14 March 2026."],
    });
  });

  it("says that an estimated ULEZ pass is one, and still says no current problems", () => {
    expect(answer({ ulezStatus: "ProbablyCompliant" })).toMatchObject({
      tone: "clear",
      headline: "No current problems on its official records",
      reasons: ["It passed its latest MOT on 14 March 2026.", "Reason from the API."],
    });
  });

  it("counts a likely ULEZ charge as a running cost", () => {
    expect(answer({ ulezStatus: "ProbablyNotCompliant" })).toMatchObject({
      ...HEADLINES.costs,
      reasons: ["Reason from the API."],
    });
  });

  it("names every open item only in the copied text", () => {
    const lines = answerLines(
      audit({ motHistory: [older, test("PASSED", ["MINOR", "PRS", "MINOR"])] }),
    );
    expect(lines).toContain("- The latest MOT (14 March 2026) recorded 2 items.");
    expect(lines).toContain("On the last MOT: Fault 1; Fault 3.");
  });

  it("does not count the tester's notes", () => {
    const noted = {
      ...test(),
      defects: [{ severity: "ADVISORY", text: "Undertray fitted", note: "PartNotSeen" as const }],
    };
    expect(answer({ motHistory: [older, noted] }).headline).toBe(
      "No current problems on its official records",
    );
  });

  it.each([
    ["2026-03-12", "It failed its MOT on 12 March 2026, then passed on 14 March 2026."],
    ["2026-03-14", "It failed its MOT on 14 March 2026, then passed a retest that day."],
  ])("never calls a car clear when it failed on %s and then passed", (completedDate, sentence) => {
    const failed = { ...test("FAILED", ["MAJOR"]), completedDate };
    expect(answer({ motHistory: [older, failed, test()] })).toMatchObject({
      tone: "attention",
      headline: "Worth viewing, but ask why it failed its MOT before it passed",
      reasons: [sentence],
    });
    expect(answer({ motHistory: [older, failed, test("PASSED", ["ADVISORY"])] }).reasons).toEqual([
      sentence,
      "The latest MOT (14 March 2026) recorded 1 item.",
    ]);
  });

  it.each([
    [
      "the mileage went down",
      { clockingDetected: true, clockingFlags: [DROP] },
      "warning",
      "Walk away unless the seller can explain the mileage",
      "The mileage went down from 82,400 on 1 May 2024 to 58,900 on 1 May 2025. That can mean clocking, a replaced dial or a typing mistake.",
    ],
    [
      "the mileage went down and the API gives no detail",
      { clockingDetected: true },
      "warning",
      "Walk away unless the seller can explain the mileage",
      "The mileage went down between two tests. That can mean clocking, a replaced dial or a typing mistake.",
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
      "The latest MOT (14 March 2026) recorded 1 item.",
    ],
    [
      "the MOT is not valid",
      { motStatus: "Not valid", motHistory: [test("PASSED", [], "2024-03-14"), older] },
      "warning",
      "Ask for a new MOT before you buy",
      "The MOT is not valid.",
    ],
    [
      "the MOT history was not read",
      { motHistory: [], motHistoryRead: false },
      "neutral",
      "We cannot answer yet, because the MOT history could not be checked",
      "The MOT history could not be checked, so we do not know about faults or mileage.",
    ],
    [
      "the latest MOT has one advisory",
      { motHistory: [older, test("PASSED", ["ADVISORY"])] },
      "attention",
      "Worth viewing, but ask about 1 item from the last MOT",
      "The latest MOT (14 March 2026) recorded 1 item.",
    ],
    [
      "the latest MOT has five items",
      { motHistory: [older, test("PASSED", Array(5).fill("MINOR"))] },
      "attention",
      "Worth viewing, but ask about 5 items from the last MOT",
      "The latest MOT (14 March 2026) recorded 5 items.",
    ],
    [
      "the car is off the road",
      { taxStatus: "SORN" },
      "attention",
      "Worth viewing, but check the running costs",
      "The car is declared off the road (SORN).",
    ],
    [
      "the car is untaxed",
      { taxStatus: "Untaxed" },
      "attention",
      "Worth viewing, but check the running costs",
      "The car is not taxed.",
    ],
    [
      "the car is not taxed for the road",
      { taxStatus: "Not Taxed for on Road Use" },
      "attention",
      "Worth viewing, but check the running costs",
      "The car is not taxed.",
    ],
    [
      "the tax date has passed",
      { taxDueDate: "2026-12-01" },
      "attention",
      "Worth viewing, but check the running costs",
      "The tax was due on 1 December 2026. Check that it was paid.",
    ],
    [
      "the car fails ULEZ",
      { ulezStatus: "NotCompliant" as const },
      "attention",
      "Worth viewing, but check the running costs",
      "Reason from the API.",
    ],
  ])("answers when %s", (_, change, tone, headline, reason) => {
    expect(answer(change)).toMatchObject({ tone, headline, reasons: [reason] });
  });

  it.each([
    ["the tax status", { taxStatus: "Unknown" }, "The tax status is not known."],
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
      "mileage readings from more than one visit",
      { motHistory: [test("PASSED", [], "2026-03-12"), test()] },
      "The mileage readings are too close together to show a pattern.",
    ],
    [
      "a mileage reading at the newest test",
      {
        motHistory: [
          test("PASSED", [], "2024-03-14"),
          older,
          { ...test(), odometerAvailable: false },
        ],
      },
      "The newest MOT has no mileage reading.",
    ],
    [
      "any test, on a new car",
      { motHistory: [], motStatus: "No details held by DVLA" },
      "There are no MOT tests on record for this car.",
    ],
  ])("never counts a missing answer as good: %s", (_, change, reason) => {
    expect(answer(change)).toMatchObject({
      tone: "neutral",
      headline: "No current problems found, but we could not check everything",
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
      "The mileage went down ",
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
    const history = [
      test("FAILED", ["MAJOR"], "2025-03-14"),
      test("PASSED", [], "2025-03-20"),
      test("PASSED", ["PRS"]),
    ];
    expect(answer({ motHistory: history }).tone).toBe("clear");
  });

  it("does not trust the word Valid once the expiry date has passed", () => {
    const stale = [test("PASSED", [], "2024-03-14"), older];
    expect(answer({ motExpiryDate: "2026-12-23", motHistory: stale }).reasons).toContain(
      "The MOT ran out on 23 December 2026.",
    );
    // Only DVSA has the new test, so the older DVLA date does not count.
    expect(answer({ motExpiryDate: "2026-03-13" }).tone).toBe("clear");
  });

  it.each(["Not valid", "Expired"])(
    "says when DVLA's %s disagrees with a newer DVSA pass, instead of calling the MOT invalid",
    (motStatus) => {
      const renewed = [older, test("PASSED", [], "2026-12-24")];
      expect(answer({ motStatus, motExpiryDate: "2026-12-22", motHistory: renewed })).toMatchObject(
        {
          tone: "attention",
          headline: "Worth viewing, but check the MOT record first",
          reasons: [
            "DVLA says the MOT is not valid, but DVSA has a pass on 24 December 2026 that lasts until 13 March 2027. DVLA's record may be behind.",
          ],
        },
      );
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

  it.each([
    [
      "its latest result is not recorded",
      { motHistory: [older, test("UNKNOWN")] },
      "The result of the latest MOT (14 March 2026) is not recorded.",
    ],
    [
      "its status is not known",
      { motStatus: "Unknown", motHistory: [older, { ...test(), expiryDate: null }] },
      "The MOT status is not known.",
    ],
    [
      "DVLA knows about a newer test",
      { motExpiryDate: "2028-03-13" },
      "DVLA shows a newer MOT that we could not read. It may list new faults.",
    ],
  ])("does not answer from an MOT record when %s", (_, change, reason) => {
    const headline = "We cannot answer yet, because the MOT record is not complete";
    expect(answer(change)).toMatchObject({ tone: "neutral", headline, reasons: [reason] });
    // A running cost must not turn a missing answer into "worth viewing".
    expect(answer({ ...change, taxStatus: "SORN" }).headline).toBe(headline);
  });

  it("allows DVLA and DVSA dates to differ by a few days", () => {
    expect(answer({ motExpiryDate: "2027-03-14" }).tone).toBe("clear");
  });

  it("mentions a fail from before an earlier pass", () => {
    const history = [
      test("FAILED", ["DANGEROUS"], "2025-03-02"),
      test("PASSED", [], "2025-03-09"),
      test(),
    ];
    expect(answer({ motHistory: history })).toMatchObject({
      tone: "clear",
      headline: "No current problems on its official records",
      reasons: [
        "It passed its latest MOT on 14 March 2026.",
        "It failed an earlier test on 2 March 2025, and has passed since.",
      ],
    });
  });

  it("does not repeat an older API's ULEZ reason when it sends no status", () => {
    const old = audit({});
    const verification = { ...old.verification, ulezStatus: undefined, ulezCompliant: false };
    expect(buyerAnswer({ ...old, verification }, TODAY).reasons).toEqual([
      "The ULEZ status is not known.",
    ]);
  });

  it.each(["Unknown", "NoneOutstanding", null, undefined] as const)(
    "does not change the answer when DVSA says %s about recalls",
    (recall) => expect(answer({ recall })).toEqual(answer({})),
  );

  it("ranks each kind of finding above the next", () => {
    const only: Record<Rule, Parameters<typeof audit>[0]> = {
      mileage: { clockingDetected: true },
      faults: { motHistory: [older, test("FAILED")] },
      recall: { recall: "Outstanding" },
      mot: { motStatus: "Not valid", motHistory: [test("PASSED", [], "2024-03-14"), older] },
      unread: { motHistory: [], motHistoryRead: false },
      incomplete: { motExpiryDate: "2028-03-13" },
      failed: { motHistory: [older, test("FAILED"), test()] },
      items: { motHistory: [older, test("PASSED", ["ADVISORY"])] },
      export: { markedForExport: true },
      record: { motStatus: "Not valid" },
      costs: { taxStatus: "SORN" },
      unknown: { ulezStatus: "Unknown" },
    };
    // The owner approved these words (#392). The rules did not change.
    const words: Record<Rule, string> = {
      mileage: "Walk away unless the seller can explain the mileage",
      faults: "Do not buy it until the MOT faults are fixed",
      recall: "Ask for the safety recall to be fixed before you buy",
      mot: "Ask for a new MOT before you buy",
      unread: "We cannot answer yet, because the MOT history could not be checked",
      incomplete: "We cannot answer yet, because the MOT record is not complete",
      failed: "Worth viewing, but ask why it failed its MOT before it passed",
      items: "Worth viewing, but ask about 1 item from the last MOT",
      export: "Worth viewing, but ask why it is marked for export",
      record: "Worth viewing, but check the MOT record first",
      costs: "Worth viewing, but check the running costs",
      unknown: "No current problems found, but we could not check everything",
    };
    const headlineOf = (rule: Rule) => words[rule];

    RULES.forEach((rule, index) => {
      expect(answer(only[rule]).headline).toBe(headlineOf(rule));
      const next = RULES[index + 1];
      if (!next) return;
      // Two rules that both set the history need the pair written out.
      const pair =
        rule === "mot"
          ? { ...only.unread, motStatus: "Not valid" }
          : rule === "unread"
            ? { ...only.unread, taxStatus: "SORN" }
            : rule === "failed"
              ? { motHistory: [older, test("FAILED"), test("PASSED", ["ADVISORY"])] }
              : { ...only[next], ...only[rule] };
      expect(answer(pair).headline, `${rule} before ${next}`).toBe(headlineOf(rule));
    });
  });

  it("copies the answer with its reasons and its limits", () => {
    const failed = audit({ clockingDetected: true, clockingFlags: [DROP], taxStatus: "SORN" });
    const lines = answerLines(failed);
    expect(lines[0]).toBe("Walk away unless the seller can explain the mileage");
    expect(lines).toContain("- The car is declared off the road (SORN).");
    expect(lines.at(-1)).toBe("We did not check for money owed on the car, theft or write-offs.");
  });
});
