import { describe, expect, it } from "vitest";
import { sourceNote } from "@/components/CaseFileShowroomStage";

describe("sourceNote", () => {
  it.each([
    ["live-production", "live", "From live DVLA and DVSA records."],
    ["mock", "mock", "Sample data, not a real car."],
    ["live-uat", "live", "Some records are test data or were not available."],
    ["live-production", "unavailable", "Some records are test data or were not available."],
    ["live-production", "unconfigured", "Some records are test data or were not available."],
  ])("describes %s and %s records", (vehicleSource, motSource, note) => {
    expect(sourceNote({ vehicleSource, motSource })).toBe(note);
  });
});
