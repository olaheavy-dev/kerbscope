import { describe, expect, it } from "vitest";

import { formatGbp, readAmount, readCount, readPercent } from "./typed";

describe("an amount that a person typed", () => {
  it.each([
    ["2000", "2000"],
    ["2,000", "2000"],
    ["£2,000", "2000"],
    ["£ 2,000", "2000"],
    ["2 000", "2000"],
    ["2\u00a0000", "2000"],
    [" 295.50 ", "295.50"],
    ["295.5", "295.5"],
    ["1,234,567.89", "1234567.89"],
    ["0", "0"],
    ["0.10", "0.10"],
    ["007", "7"],
    // As floating point numbers, these are not whole pence.
    ["1.15", "1.15"],
    ["4.35", "4.35"],
    ["99999999.99", "99999999.99"],
  ])("reads %j", (typed, exact) => expect(readAmount(typed)).toBe(exact));

  it.each([
    "-295",
    "£-295",
    "2,00",
    "20,00",
    // Pence after a comma, as in the rest of Europe. Without this rule it is 29,550 pounds.
    "295,50",
    "2.000",
    "2.000,00",
    "2 00",
    "2, 000",
    "1,000 000",
    "1,0000",
    "0,500",
    "295.",
    ".50",
    "295.505",
    "2k",
    "1e3",
    "0x10",
    "Infinity",
    "NaN",
    "£",
    "two",
    "295 a month",
    "295-300",
    "11.9%",
    "££5",
    "5£",
    "٢٠٠",
    "1".repeat(40),
  ])("refuses %j", (typed) => expect(readAmount(typed)).toBeNull());

  it("gives back every penny of many made-up amounts, in each way to write them", () => {
    for (let index = 0; index < 4000; index++) {
      const pounds = String((index * 7919 * 104_729) % 100_000_000);
      const pence = String((index * 37) % 100).padStart(2, "0");
      const groups = pounds.replace(/\B(?=(\d{3})+$)/g, ",");
      const exact = `${pounds}.${pence}`;
      expect(readAmount(exact)).toBe(exact);
      expect(readAmount(`£${groups}.${pence}`)).toBe(exact);
      expect(readAmount(`${groups.replaceAll(",", " ")}.${pence}`)).toBe(exact);
    }
  });
});

it("reads whole numbers only", () => {
  expect(["48", " 48 ", "1,200", "0"].map(readCount)).toEqual(["48", "48", "1200", "0"]);
  for (const typed of ["48.5", "48.0", "-1", "£48", "4 8", "four", "48 months"]) {
    expect(readCount(typed), typed).toBeNull();
  }
});

it("reads a percentage, with or without its sign", () => {
  expect(["11.9", "11.9%", "11.9 %", "0"].map(readPercent)).toEqual(["11.9", "11.9", "11.9", "0"]);
  for (const typed of ["-1", "£11.9", "11,9", "11.9.1", "%"]) {
    expect(readPercent(typed), typed).toBeNull();
  }
});

it("writes pounds, and pence only when there are some", () => {
  expect([23170, 295.5, 0, "120399999987.99"].map(formatGbp)).toEqual([
    "£23,170",
    "£295.50",
    "£0",
    "£120,399,999,987.99",
  ]);
});
