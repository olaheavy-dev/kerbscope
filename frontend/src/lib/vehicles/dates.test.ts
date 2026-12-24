import { describe, expect, it } from "vitest";
import { formatDate, formatMonth, withPlainDates } from "./dates";

describe("formatDate", () => {
  it("writes a date as people say it", () => {
    expect(formatDate("2026-03-14")).toBe("14 March 2026");
  });

  it.each(["", "Unknown", "2026-02-31", "2026-13-01"])("leaves %j alone", (text) => {
    expect(formatDate(text)).toBe(text);
  });

  it("writes a month, and leaves anything else alone", () => {
    expect(formatMonth("2017-03")).toBe("March 2017");
    expect(formatMonth("Not recorded")).toBe("Not recorded");
  });

  it("rewrites every date in a sentence", () => {
    expect(withPlainDates("Fell between 2024-05-01 and 2025-05-01.")).toBe(
      "Fell between 1 May 2024 and 1 May 2025.",
    );
  });
});
