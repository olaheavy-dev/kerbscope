import { describe, expect, it } from "vitest";
import { carName, plainName, sentenceCase } from "./carName";
import { formatWhen } from "./dates";

describe("plainName", () => {
  it.each([
    ["FORD FIESTA", "Ford Fiesta"],
    ["BMW 3 SERIES", "BMW 3 Series"],
    ["VOLKSWAGEN GOLF GTI", "Volkswagen Golf GTI"],
    ["MERCEDES-BENZ C", "Mercedes-Benz C"],
    ["KIA NIRO", "Kia Niro"],
    ["TOYOTA C-HR", "Toyota C-HR"],
    ["VAUXHALL CORSA SXI", "Vauxhall Corsa SXI"],
    ["TESLA MODEL 3", "Tesla Model 3"],
    ["VOLVO XC90", "Volvo XC90"],
    ["VOLKSWAGEN UP!", "Volkswagen Up!"],
    ["KIA PRO CEED", "Kia Pro Ceed"],
    ["VOLKSWAGEN NEW BEETLE", "Volkswagen New Beetle"],
    ["Golf R-Line", "Golf R-Line"],
  ])("%s", (raw, plain) => expect(plainName(raw)).toBe(plain));
});

it("leaves out what DVLA does not know", () => {
  expect(carName({ yearOfManufacture: 2017, make: "FORD", model: "FIESTA" })).toBe(
    "2017 Ford Fiesta",
  );
  expect(carName({ yearOfManufacture: null, make: "FORD", model: "Unknown" })).toBe("Ford");
  expect(carName({ yearOfManufacture: null, make: "UNKNOWN", model: "Unknown" })).toBe("This car");
  expect(sentenceCase("HYBRID ELECTRIC")).toBe("Hybrid electric");
});

describe("formatWhen, in UK time", () => {
  const now = new Date("2026-07-02T08:00:00Z");
  it.each([
    ["2026-07-02T08:15:00Z", "today, 9:15am"],
    ["2026-07-01T14:40:00Z", "yesterday, 3:40pm"],
    ["2026-07-01T23:30:00Z", "today, 12:30am"],
    ["2026-06-30T14:40:00Z", "30 June 2026, 3:40pm"],
    ["not a date", null],
  ])("%s is %s", (utc, words) => expect(formatWhen(utc, now)).toBe(words));
});
