import { savedParts } from "./savedWords";

it("gives each fact from the records its own part, with plain dates", () => {
  expect(
    savedParts(
      "DVSA (sample data) mileage check: The mileage went down from 82,400 on 2025-06-12.\nDVLA: Taxed.\nWe compared 3 readings.",
    ),
  ).toEqual([
    {
      source: "DVSA (sample data) mileage check:",
      text: "The mileage went down from 82,400 on 12 June 2025.",
    },
    { source: "DVLA:", text: "Taxed." },
    { text: "We compared 3 readings." },
  ]);
});

it("leaves every other answer whole, with its lines", () => {
  expect(savedParts("First line.\nSecond line: more.")).toEqual([
    { text: "First line.\nSecond line: more." },
  ]);
  expect(savedParts("Consumer Rights Act 2015 s.22: You have 30 days.")).toEqual([
    { source: "Consumer Rights Act 2015 s.22:", text: "You have 30 days." },
  ]);
});
