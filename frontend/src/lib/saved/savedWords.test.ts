import { savedParts } from "./savedWords";

it("gives each fact from the records its own part, with plain dates", () => {
  expect(
    savedParts(
      "DVSA (sample data) mileage check: The mileage went down from 82,400 on 2025-06-12.\nDVLA: Taxed.\nWe compared 3 readings.",
    ),
  ).toEqual([
    {
      source: "DVSA (sample data) mileage check",
      text: "The mileage went down from 82,400 on 12 June 2025.",
    },
    { source: "DVLA", text: "Taxed." },
    { text: "We compared 3 readings." },
  ]);
});

it.each([
  ["s.22", "section 22"],
  ["s.19(14)", "section 19(14)"],
  ["s.19 & s.23", "sections 19 and 23"],
  ["s.9, s.20 & s.22", "sections 9, 20 and 22"],
  ["s.2 & s.3 (Trader scope)", "sections 2 and 3 (Trader scope)"],
])("writes %s as words, without the colon of the line", (short, words) => {
  expect(savedParts(`Consumer Rights Act 2015 ${short}: You have rights.`)[0]!.source).toBe(
    `Consumer Rights Act 2015, ${words}`,
  );
});

it("leaves every other answer whole, with its lines", () => {
  expect(savedParts("First line.\nSecond line: more.")).toEqual([
    { text: "First line.\nSecond line: more." },
  ]);
  expect(savedParts("Consumer Rights Act 2015 s.22: You have 30 days.")).toEqual([
    { source: "Consumer Rights Act 2015, section 22", text: "You have 30 days." },
  ]);
});
