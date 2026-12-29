import { describe, expect, it } from "vitest";
import { SEVERITY_PIN_CLASS, motResultTone, severityTone } from "./severity";

describe("severityTone", () => {
  it.each([
    ["DANGEROUS", "danger"],
    ["Major", "danger"],
    ["FAIL", "danger"],
    ["ADVISORY", "warning"],
    ["minor", "warning"],
    ["PRS", "neutral"],
    ["NON SPECIFIC", "neutral"],
  ] as const)("shows %s as %s", (severity, tone) => {
    expect(severityTone(severity)).toBe(tone);
  });

  it("never gives a pin the main colour or the green of good news", () => {
    expect(Object.values(SEVERITY_PIN_CLASS).join(" ")).not.toMatch(/accent|success|cta/);
  });
});

describe("motResultTone", () => {
  it.each([
    ["PASSED", "pass"],
    ["PASS", "pass"],
    ["FAILED", "fail"],
    ["FAIL", "fail"],
    ["ABANDONED", "unknown"],
    ["UNKNOWN", "unknown"],
  ] as const)("reads %s as %s", (result, tone) => {
    expect(motResultTone(result)).toBe(tone);
  });
});
