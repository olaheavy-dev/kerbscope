import { describe, expect, it } from "vitest";

import { formatMoney, parseMoney } from "./money";

describe("parseMoney", () => {
  it.each([
    ["45", 45],
    ["45.5", 45.5],
    ["£1,234.50", 1234.5],
    [" £ 60.00 ", 60],
    ["-10", -10],
    ["-£10.25", -10.25],
    ["£-10.25", -10.25],
    ["1000000", 1000000],
  ])("reads %j", (text, amount) => {
    expect(parseMoney(text)).toBe(amount);
  });

  it.each(["", "£", "abc", "45.555", "1,50", "12,34.00", "1.2.3", "--5", "4 5", "1e3", "Infinity"])(
    "refuses %j",
    (text) => {
      expect(parseMoney(text)).toBeNull();
    },
  );
});

it("writes pounds and pence", () => {
  expect(formatMoney(1234.5)).toBe("£1,234.50");
  expect(formatMoney(-10)).toBe("-£10.00");
});
